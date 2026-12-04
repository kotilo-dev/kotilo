namespace Hub.Service.Tests;

/// <summary>
/// Test classes that swap Serilog's static <c>Log.Logger</c> to capture what the hub logs. They run
/// alone: in parallel, one class's capture replaced the other's mid-test and the expected line
/// went to the wrong sink (seen once on macOS CI).
/// </summary>
[CollectionDefinition(Name, DisableParallelization = true)]
public sealed class GlobalLoggerTests
{
    public const string Name = "Global Serilog logger";
}
