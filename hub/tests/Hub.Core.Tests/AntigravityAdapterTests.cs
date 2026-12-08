using System.Text;
using System.Text.Json.Nodes;
using Hub.Core.Adapters;
using Hub.Core.Hooks;
using Hub.Core.Sessions;

namespace Hub.Core.Tests;

/// <summary>Antigravity CLI hook mapping on the synthetic payloads in <c>adapters/antigravity/fixtures/hooks.jsonl</c>.</summary>
public class AntigravityAdapterTests
{
    private const string Conversation = "accf20b1-6cb6-4e48-b836-b404dac9db54";

    /// <summary>A payload as agenthub-hook delivers it: the sidecar's Antigravity rules applied (crates/hook <c>scrub_antigravity</c>).</summary>
    private static HookEvent Parse(JsonObject payload, int second = 0)
    {
        if (payload["lastUserInput"]?.GetValue<string>() is { } input)
        {
            payload["prompt_length"] = input.Length;
        }

        payload.Remove("lastUserInput");
        if (payload["error"]?.GetValue<string>() is { Length: > 0 })
        {
            payload["has_error"] = true;
        }

        payload.Remove("error");
        var envelope = new JsonObject
        {
            ["v"] = 1,
            ["agent"] = AgentIds.Antigravity,
            ["event"] = payload["hookEventName"]!.GetValue<string>(),
            ["receivedAt"] = new DateTimeOffset(2026, 12, 8, 10, 0, second, TimeSpan.Zero).ToString("O"),
            ["paneId"] = "pane-3",
            ["payload"] = payload,
        };
        var e = HookEventParser.Parse(Encoding.UTF8.GetBytes(envelope.ToJsonString()), TestAdapters.BuiltIn, out var error);
        error.Should().Be(HookParseError.None);
        return e!;
    }

    private static List<HookEvent> FixtureEvents()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !Directory.Exists(Path.Combine(dir.FullName, "adapters")))
        {
            dir = dir.Parent;
        }

        var lines = File.ReadAllLines(Path.Combine(dir!.FullName, "adapters", "antigravity", "fixtures", "hooks.jsonl"));
        return lines.Where(l => l.Length > 0).Select((l, i) => Parse(JsonNode.Parse(l)!.AsObject(), i)).ToList();
    }

    [Fact]
    public void Fixture_session_walks_through_the_expected_states()
    {
        var events = FixtureEvents();
        SessionInfo? session = null;
        var states = new List<SessionState>();
        foreach (var e in events)
        {
            (session, _) = SessionStateMachine.Apply(session, e, TimeZoneInfo.Utc);
            states.Add(session.State);
        }

        events.Select(e => e.Kind).Should().Equal(
            HookEventKind.SessionStart,
            HookEventKind.UserPromptSubmit,
            HookEventKind.PostToolUseFailure,
            HookEventKind.PostToolUse,
            HookEventKind.Working,
            HookEventKind.Stop);
        states.Should().Equal(
            SessionState.Idle,
            SessionState.Working,
            SessionState.Working,
            SessionState.Working,
            SessionState.Working,
            SessionState.Idle);
        events.Should().OnlyContain(e => e.Agent == AgentIds.Antigravity && e.SessionId == Conversation && e.Cwd == @"C:\work\shop-api");

        events[1].PromptLength.Should().Be(32);
        events[2].ToolName.Should().Be("run_command");
        events[2].ToolCommand.Should().Be("npm test");
        events[2].ToolUseId.Should().Be("toolu_01");
        events[3].ToolName.Should().Be("write_to_file");
        events[3].ToolPath.Should().Be(@"C:\work\shop-api\src\app.ts");
        events[0].Model.Should().BeNull("\"auto\" is agy's default choice, not a model");
        session!.ProjectRoot.Should().Be(@"C:\work\shop-api");
        session.PaneId.Should().Be("pane-3");
    }

    [Theory]
    [InlineData("Stop", null, "NO_TOOL_CALL", false, HookEventKind.Stop)]
    [InlineData("Stop", null, "USER_CANCELED", false, HookEventKind.Interrupt)]
    [InlineData("Stop", null, "ERROR", false, HookEventKind.Error)]
    [InlineData("Stop", null, "MAX_INVOCATIONS", false, HookEventKind.Stop)]
    [InlineData("PreInvocation", 0, null, false, HookEventKind.UserPromptSubmit)]
    [InlineData("PreInvocation", 3, null, false, HookEventKind.Working)]
    [InlineData("PostToolUse", null, null, true, HookEventKind.PostToolUseFailure)]
    [InlineData("PostToolUse", null, null, false, HookEventKind.PostToolUse)]
    [InlineData("PreToolUse", null, null, false, HookEventKind.PreToolUse)]
    [InlineData("Unknown", null, null, false, HookEventKind.Other)]
    public void Events_map_to_kinds(string name, int? invocation, string? reason, bool hasError, HookEventKind expected) =>
        AntigravityAdapter.Kind(name, invocation, reason, hasError).Should().Be(expected);

    [Fact]
    public void Falls_back_to_the_first_workspace_and_needs_a_conversation_id()
    {
        var e = Parse(JsonNode.Parse("""{"conversationId":"c1","hookEventName":"SessionStart","workspacePaths":["C:\\a","C:\\b"],"modelName":"gemini-3-pro"}""")!.AsObject());
        e.Cwd.Should().Be(@"C:\a");
        e.Model.Should().Be("gemini-3-pro");

        var envelope = """{"v":1,"agent":"antigravity","event":"Stop","receivedAt":"2026-12-08T10:00:00Z","payload":{"hookEventName":"Stop"}}""";
        HookEventParser.Parse(Encoding.UTF8.GetBytes(envelope), TestAdapters.BuiltIn, out _).Should().BeNull();
    }
}
