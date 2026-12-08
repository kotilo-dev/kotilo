using System.Text.Json;
using Hub.Core.Sessions;

namespace Hub.Infrastructure.Usage;

/// <summary>
/// Loads <c>models.json</c> (model prefix → context window, spec §18.4) from the data folder, creating it from the
/// shipped default on first run. The shipped defaults always apply under the user's entries, so prefixes added in a
/// later version reach users whose file was created earlier. An invalid edit keeps the last good table. Windows an agent
/// reports for its own models (Codex rollouts) fill the gaps between the defaults and the user's file; they live in
/// memory only.
/// </summary>
public sealed class ModelContextProvider(string path)
{
    private const string DefaultResource = "Hub.Infrastructure.Usage.models.default.json";

    private readonly Lock _gate = new();
    private readonly Dictionary<string, long> _reported = new(StringComparer.OrdinalIgnoreCase);
    private string? _userJson;

    public ModelContextTable Current { get; private set; } = ModelContextTable.Empty;

    /// <summary>Adds windows an agent reported for its models; returns true when the table changed.</summary>
    public bool Learn(IReadOnlyDictionary<string, long> windows)
    {
        lock (_gate)
        {
            var changed = false;
            foreach (var (model, window) in windows)
            {
                if (window > 0 && (!_reported.TryGetValue(model, out var known) || known != window))
                {
                    _reported[model] = window;
                    changed = true;
                }
            }

            if (changed)
            {
                Current = ModelContextTable.Merge(DefaultJson(), _userJson ?? "{}", _reported);
            }

            return changed;
        }
    }

    public static string DefaultJson()
    {
        using var stream = typeof(ModelContextProvider).Assembly.GetManifestResourceStream(DefaultResource)
            ?? throw new InvalidOperationException("Default models resource missing.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    public bool Load()
    {
        try
        {
            if (!File.Exists(path))
            {
                File.WriteAllText(path, DefaultJson());
            }

            var userJson = File.ReadAllText(path);
            lock (_gate)
            {
                Current = ModelContextTable.Merge(DefaultJson(), userJson, _reported);
                _userJson = userJson;
            }

            return true;
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
        {
            if (Current.WindowFor("claude-") is null)
            {
                Current = ModelContextTable.Parse(DefaultJson());
            }

            return false;
        }
    }
}
