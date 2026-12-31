using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;
using petooh;

[TestClass]
public sealed class CommandLineTests
{
    private static async Task<(int ExitCode, string Output, string Error)> Run(params string[] args)
    {
        var (code, bytes, error) = await RunBytes([], args);
        return (code, Encoding.UTF8.GetString(bytes), error);
    }

    private static async Task<(int ExitCode, byte[] Output, string Error)> RunBytes(byte[] input, params string[] args)
    {
        var start = new ProcessStartInfo("dotnet")
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            WorkingDirectory = AppContext.BaseDirectory
        };
        start.ArgumentList.Add(typeof(Interpreter).Assembly.Location);
        foreach (var arg in args)
            start.ArgumentList.Add(arg);

        using var process = Process.Start(start)!;
        using var output = new MemoryStream();
        var copy = process.StandardOutput.BaseStream.CopyToAsync(output);
        var error = process.StandardError.ReadToEndAsync();
        async Task SendInput()
        {
            await process.StandardInput.BaseStream.WriteAsync(input);
            process.StandardInput.Close();
        }

        try
        {
            await Task.WhenAll(SendInput(), process.WaitForExitAsync(), copy, error)
                .WaitAsync(TimeSpan.FromSeconds(10));
        }
        finally
        {
            if (!process.HasExited)
                process.Kill();
        }
        return (process.ExitCode, output.ToArray(), await error);
    }

    [TestMethod]
    public async Task SharedPrograms()
    {
        const string result = @"((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))";
        var suite = Path.Combine(AppContext.BaseDirectory, "suite");
        var deviations = Path.Combine(AppContext.BaseDirectory, "deviations.txt");
        var known = new Dictionary<string, string>();
        if (File.Exists(deviations))
        {
            foreach (var line in File.ReadLines(deviations))
            {
                var row = Regex.Match(line, @"^([\w-]+(?:/[\w-]+)*) " + result + "$");
                Assert.IsTrue(row.Success, line);
                Assert.IsTrue(known.TryAdd(row.Groups[1].Value, row.Groups[2].Value), line);
            }
        }

        var seen = new HashSet<string>();
        var unexpected = new List<string>();
        int conforms = 0, differences = 0;
        foreach (var line in File.ReadLines(Path.Combine(suite, "cases.txt")))
        {
            var row = Regex.Match(line, @"^([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) " + result + "$");
            Assert.IsTrue(row.Success, line);
            var name = row.Groups[1].Value;
            var input = row.Groups[2].Value;
            var standard = row.Groups[3].Value;
            Assert.IsTrue(seen.Add(name), $"Duplicate case: {name}");
            known.Remove(name, out var deviation);
            Assert.AreNotEqual(standard, deviation, $"Remove stale deviation: {name}");
            var expected = deviation ?? standard;

            byte[] data = input == "-" ? [] : await File.ReadAllBytesAsync(Path.Combine(suite, input));
            var (code, output, error) = await RunBytes(data, Path.Combine(suite, name + ".koko"));
            var status = (code, error.TrimEnd()) switch
            {
                (0, "") => "ok",
                (1, var message) when message.StartsWith("Cannot move left of the first cell at instruction ") => "runtime",
                (1, "Incomplete command at the end of the program.") => "syntax",
                (1, var message) when Regex.IsMatch(message, @"^(Invalid command ending at character|Unmatched [Kk]ud at instruction) \d+\.$") => "syntax",
                _ => throw new AssertFailedException($"{name}: CLI failed ({code}): {error}")
            };
            var actual = status + " " + (output.Length == 0 ? "-" : Convert.ToHexString(output));
            var detail = $"{name}: expected {expected}, got {actual}";
            Console.WriteLine(detail);
            if (actual != expected)
                unexpected.Add(detail);
            else if (deviation is null)
                conforms++;
            else
                differences++;
        }

        Assert.IsNotEmpty(seen, "Empty PETOOH test suite");
        Assert.IsEmpty(known, $"Unknown deviations: {string.Join(", ", known.Keys)}");
        if (Environment.GetEnvironmentVariable("PETOOH_REPORT") is { } report)
            await File.WriteAllTextAsync(report, $"{conforms} {differences} 0 {unexpected.Count}\n");
        Assert.IsEmpty(unexpected, string.Join(Environment.NewLine, unexpected));
    }

    [TestMethod]
    public async Task RepositoryExamplePrintsPetooh()
    {
        var result = await Run("test.koko");
        Assert.AreEqual((0, "PETOOH", ""), result);
    }

    [TestMethod]
    [DataRow("Kud", "Unmatched Kud")]
    [DataRow("Ko kud", "Unmatched kud")]
    [DataRow("Kudak", "Incomplete command")]
    [DataRow("kudah", "first cell")]
    public async Task InvalidProgramFailsWithoutAStackTrace(string code, string message)
    {
        var path = Path.GetTempFileName();
        try
        {
            await File.WriteAllTextAsync(path, code);
            var result = await Run(path);
            AssertError(result, message);
        }
        finally
        {
            File.Delete(path);
        }
    }

    [TestMethod]
    public async Task InvalidArgumentsAndMissingFilesFail()
    {
        AssertError(await Run(), "Usage");
        AssertError(await Run("missing.koko"), "file");
        AssertError(await Run("test.koko", "--unknown"), "Usage");
    }

    [TestMethod]
    public async Task DebuggerRequiresAnInteractiveTerminal()
    {
        AssertError(await Run("test.koko", "-d"), "terminal");
    }

    private static void AssertError((int ExitCode, string Output, string Error) result, string message)
    {
        Assert.AreEqual(1, result.ExitCode);
        Assert.AreEqual("", result.Output);
        Assert.Contains(message, result.Error);
        Assert.DoesNotContain("Exception", result.Error);
    }
}
