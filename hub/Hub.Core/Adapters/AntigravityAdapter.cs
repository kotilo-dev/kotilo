using System.Text.Json;
using Hub.Core.Hooks;

namespace Hub.Core.Adapters;

/// <summary>
/// Antigravity CLI (<c>agy</c>) lifecycle hooks: the "Lifecycle Hooks (<c>hooks.json</c>)" document built into agy 1.5.26
/// (D-092). Payloads are camelCase; the session key is <c>conversationId</c> (what <c>agy --conversation</c> resumes).
/// Kotilo registers <c>SessionStart</c>, <c>PreInvocation</c>, <c>PostToolUse</c> and <c>Stop</c>. <c>PreInvocation</c> fires
/// before every model call: call 0 (<c>invocationNum</c>) starts the turn, the later ones follow tool results and mean the agent
/// is working again (which also ends a permission wait). <c>PreToolUse</c> is not registered: it is a deciding hook.
/// agenthub-hook replaces <c>lastUserInput</c> by <c>prompt_length</c> and <c>error</c> by <c>has_error</c> and keeps only
/// command / path arguments of <c>toolCall.args</c> (AGENTS.md rule 5).
/// </summary>
public sealed class AntigravityAdapter : IAgentAdapter
{
    /// <summary>What agy reports when the user did not pick a model; not a model name.</summary>
    private const string AutoModel = "auto";

    public string Id => AgentIds.Antigravity;

    public string DisplayName => "Antigravity CLI";

    public HookEvent? Map(HookEnvelope envelope)
    {
        var p = envelope.Payload;
        var sessionId = JsonFields.GetString(p, "conversationId");
        if (string.IsNullOrWhiteSpace(sessionId))
        {
            return null;
        }

        var hasError = JsonFields.GetBool(p, "has_error") == true;
        var reason = JsonFields.GetString(p, "terminationReason");
        var kind = Kind(envelope.Event, JsonFields.GetInt(p, "invocationNum"), reason, hasError);
        var call = JsonFields.GetObject(p, "toolCall");
        var args = call is { } c ? JsonFields.GetObject(c, "args") : null;
        var model = JsonFields.GetString(p, "modelName");
        return new HookEvent(sessionId, kind, envelope.Event, envelope.ReceivedAt)
        {
            Agent = Id,
            PaneId = envelope.PaneId,
            WorkspaceId = envelope.WorkspaceId,
            TranscriptPath = JsonFields.GetString(p, "transcriptPath"),
            Cwd = JsonFields.GetString(p, "cwd") ?? FirstWorkspace(p),
            Model = string.Equals(model, AutoModel, StringComparison.OrdinalIgnoreCase) ? null : model,
            ToolName = call is { } n ? JsonFields.GetString(n, "name") : null,
            ToolUseId = call is { } i ? JsonFields.GetString(i, "id") : null,
            ToolCommand = args is { } a1 ? AdapterMapping.Clip(JsonFields.GetString(a1, "CommandLine"), AdapterMapping.MaxCommandLength) : null,
            ToolPath = args is { } a2
                ? AdapterMapping.Clip(JsonFields.GetString(a2, "TargetFile") ?? JsonFields.GetString(a2, "Path"), AdapterMapping.MaxCommandLength)
                : null,
            Reason = reason,
            ErrorType = kind == HookEventKind.Error ? "api" : null,
            PromptLength = kind == HookEventKind.UserPromptSubmit ? JsonFields.GetInt(p, "prompt_length") : null,
            HookPid = envelope.HookPid,
            ParentPid = envelope.ParentPid,
            ProcessChain = envelope.ProcessChain,
        };
    }

    /// <param name="reason"><c>Stop.terminationReason</c> without its enum prefix (<c>NO_TOOL_CALL</c>, <c>USER_CANCELED</c>, …).</param>
    internal static HookEventKind Kind(string name, int? invocation, string? reason, bool hasError) => name switch
    {
        "SessionStart" => HookEventKind.SessionStart,
        "PreInvocation" => invocation is null or 0 ? HookEventKind.UserPromptSubmit : HookEventKind.Working,
        "PostToolUse" => hasError ? HookEventKind.PostToolUseFailure : HookEventKind.PostToolUse,
        "Stop" => reason switch
        {
            "USER_CANCELED" => HookEventKind.Interrupt,
            "ERROR" => HookEventKind.Error,
            _ => HookEventKind.Stop,
        },

        // Not registered by Kotilo, mapped in case a user adds them to the same file.
        "PreToolUse" => HookEventKind.PreToolUse,
        "PostInvocation" => HookEventKind.Working,
        _ => HookEventKind.Other,
    };

    private static string? FirstWorkspace(JsonElement p) =>
        p.ValueKind == JsonValueKind.Object && p.TryGetProperty("workspacePaths", out var paths) && paths.ValueKind == JsonValueKind.Array
            ? paths.EnumerateArray().Where(r => r.ValueKind == JsonValueKind.String).Select(r => r.GetString()).FirstOrDefault()
            : null;
}
