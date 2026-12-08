using System.Text.Json;
using System.Text.Json.Nodes;
using Hub.Core.Adapters;
using Hub.Infrastructure.Hooks;

namespace Hub.Infrastructure.Antigravity;

/// <summary>
/// Kotilo's named hook in Antigravity's user <c>hooks.json</c> (<c>~/.gemini/config/hooks.json</c>, shared by agy and the IDE;
/// the format is the "Lifecycle Hooks" document built into agy 1.5.26, D-092): <c>{"kotilo": {"SessionStart": [handler],
/// "PostToolUse": [{matcher: "*", hooks: [handler]}], …}}</c>, timeouts in seconds. Other named hooks in the file are never
/// touched. agy runs a command through <c>cmd /c</c> on Windows from a Go process, whose argument quoting breaks a quoted
/// exe path: the command is the unquoted form (8.3 path when it has spaces), as for Codex.
/// </summary>
public sealed class AntigravityHooksInstaller(string hooksPath, string hookExePath, TimeProvider? time = null) : IHookInstaller
{
    /// <summary>Seconds (agy's default is 30): process start plus the sidecar's 300 ms hub budget fit easily.</summary>
    public const int TimeoutSeconds = 5;

    /// <summary>The named hook Kotilo owns: the brand's exe prefix (<c>kotilo</c>).</summary>
    public static string HookName => Hub.Core.Brand.Current.ExePrefix;

    /// <summary>Events Kotilo registers; <c>PostToolUse</c> is a tool event and needs a matcher (<c>*</c> = every tool).</summary>
    public static readonly IReadOnlyList<HookEventSpec> Events =
    [
        new("SessionStart", TimeoutSeconds),
        new("PreInvocation", TimeoutSeconds),
        new("PostToolUse", TimeoutSeconds, "*"),
        new("Stop", TimeoutSeconds),
    ];

    private readonly JsonHooksMerger _hooks = new(
        new JsonHooksOptions(hooksPath, AgentIds.Antigravity, Events, HookEntryShape.NamedHook, HookShell.CmdUnquoted)
        {
            HooksKey = HookName,
            DefaultTimeout = TimeoutSeconds,
            Description = "Antigravity hooks",
        },
        hookExePath,
        time);

    public string ConfigPath => hooksPath;

    public string CommandFor(string eventName) => _hooks.CommandFor(eventName);

    public HookStatus GetStatus()
    {
        JsonObject root;
        try
        {
            root = _hooks.File.Load();
        }
        catch (Exception ex) when (ex is JsonException or InvalidDataException)
        {
            return new HookStatus(HookInstallState.InvalidConfig, hooksPath);
        }

        var state = _hooks.GetState(root);
        var disabled = (root[HookName] as JsonObject)?["enabled"]?.GetValueKind() == JsonValueKind.False;
        return new HookStatus(state, hooksPath) { Hint = state != HookInstallState.Missing && disabled ? HookHints.HooksDisabled : null };
    }

    public string? Install() => _hooks.Install();

    public string? Uninstall() => _hooks.Uninstall();

    public IReadOnlyList<string> ReferencedHookExes() => _hooks.ReferencedHookExes();
}
