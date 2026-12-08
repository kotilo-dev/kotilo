using System.Text.Json.Nodes;
using Hub.Core.Adapters;
using Hub.Infrastructure.Antigravity;

namespace Hub.Infrastructure.Tests;

/// <summary>Antigravity's user <c>hooks.json</c>: one named hook for Kotilo, the user's named hooks untouched. Temp folder only.</summary>
public sealed class AntigravityHooksInstallerTests : IDisposable
{
    private const string HookExe = @"C:\Users\u\AppData\Local\agent-hub\hub\bin\agenthub-hook.exe";
    private readonly TempDir _dir = new();

    public void Dispose() => _dir.Dispose();

    private static JsonObject Read(string path) => (JsonObject)JsonNode.Parse(File.ReadAllText(path))!;

    private static string Expected(string eventName) =>
        OsForm.Pick($"{HookExe} --agent antigravity --event {eventName}", $"'{HookExe}' --agent antigravity --event {eventName}");

    [Fact]
    public void Writes_one_named_hook_with_flat_handlers_and_a_matcher_group_for_tool_events()
    {
        var path = Path.Combine(_dir.Path, "config", "hooks.json");
        var installer = new AntigravityHooksInstaller(path, HookExe);

        installer.Install().Should().BeNull("there was no file to back up");

        var root = Read(path);
        root.Select(kv => kv.Key).Should().Equal(AntigravityHooksInstaller.HookName);
        var hook = (JsonObject)root[AntigravityHooksInstaller.HookName]!;
        hook.Select(kv => kv.Key).Should().Equal("SessionStart", "PreInvocation", "PostToolUse", "Stop");
        hook.Select(kv => kv.Key).Should().NotContain("PreToolUse", "a deciding hook would make Kotilo part of agy's permission answer");

        var flat = (JsonObject)hook["Stop"]![0]!;
        flat["type"]!.GetValue<string>().Should().Be("command");
        flat["command"]!.GetValue<string>().Should().Be(Expected("Stop"));
        flat["timeout"]!.GetValue<int>().Should().Be(5);
        flat.ContainsKey("hooks").Should().BeFalse("SessionStart, PreInvocation and Stop take handlers directly");

        var group = (JsonObject)hook["PostToolUse"]![0]!;
        group["matcher"]!.GetValue<string>().Should().Be("*");
        group["hooks"]![0]!["command"]!.GetValue<string>().Should().Be(Expected("PostToolUse"));

        installer.GetStatus().Should().Be(new HookStatus(HookInstallState.Installed, path));
        installer.Install().Should().BeNull("an installed hook is left alone");
    }

    [Fact]
    public void Keeps_the_users_named_hooks_and_restores_the_file_on_uninstall()
    {
        var path = _dir.File("hooks.json");
        var user = """
            {
              "lint-checker": { "PostToolUse": [ { "matcher": "run_command", "hooks": [ { "command": "./scripts/lint.sh", "timeout": 10 } ] } ] },
              "reminder": { "PreInvocation": [ { "type": "command", "command": "./scripts/reminder.sh" } ] }
            }
            """;
        File.WriteAllText(path, user);
        var installer = new AntigravityHooksInstaller(path, HookExe);

        installer.Install().Should().NotBeNull("the user's file is backed up first");

        var root = Read(path);
        root.Select(kv => kv.Key).Should().Equal("lint-checker", "reminder", AntigravityHooksInstaller.HookName);
        installer.ReferencedHookExes().Should().Equal(HookExe);

        installer.Uninstall().Should().NotBeNull();

        JsonNode.DeepEquals(Read(path), JsonNode.Parse(user)).Should().BeTrue();
        installer.GetStatus().State.Should().Be(HookInstallState.Missing);
    }

    [Fact]
    public void Repairs_an_outdated_entry_and_reports_a_disabled_hook()
    {
        var path = _dir.File("hooks.json");
        var old = @"C:\old\agenthub-hook.exe";
        File.WriteAllText(path, $$"""
            { "{{AntigravityHooksInstaller.HookName}}": { "enabled": false, "Stop": [ { "type": "command", "command": "{{old.Replace(@"\", @"\\", StringComparison.Ordinal)}} --agent antigravity --event Stop" } ] } }
            """);
        var installer = new AntigravityHooksInstaller(path, HookExe);

        installer.GetStatus().State.Should().Be(HookInstallState.Outdated);
        installer.Install();

        var hook = (JsonObject)Read(path)[AntigravityHooksInstaller.HookName]!;
        ((JsonArray)hook["Stop"]!).Should().ContainSingle().Which!["command"]!.GetValue<string>().Should().Be(Expected("Stop"));
        hook["enabled"]!.GetValue<bool>().Should().BeFalse("the user's switch is theirs");
        installer.GetStatus().Should().Be(new HookStatus(HookInstallState.Installed, path) { Hint = HookHints.HooksDisabled });

        installer.Uninstall();
        Read(path)[AntigravityHooksInstaller.HookName]!.ToJsonString().Should().Be("""{"enabled":false}""");
    }

    [Fact]
    public void An_unreadable_file_is_reported_and_never_rewritten()
    {
        var path = _dir.File("hooks.json");
        File.WriteAllText(path, "{ not json");
        var installer = new AntigravityHooksInstaller(path, HookExe);

        installer.GetStatus().State.Should().Be(HookInstallState.InvalidConfig);
        installer.Invoking(i => i.Install()).Should().Throw<HookConfigException>();
        File.ReadAllText(path).Should().Be("{ not json");
    }
}
