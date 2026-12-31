using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;

[assembly: Parallelize(Scope = ExecutionScope.MethodLevel)]

[TestClass]
public sealed class CommandLineTests
{
    private const string Usage = "Usage: dotnet Petooh.dll <file.koko>";
    private const string FileError = "Cannot read the program file. Check the path and permissions.";

    private static async Task<(int ExitCode, string Output, string Error)> Run(params string[] args)
    {
        var (code, bytes, error) = await RunBytes([], args);
        return (code, Encoding.UTF8.GetString(bytes), error);
    }

    private static async Task<(int ExitCode, byte[] Output, string Error)> RunBytes(byte[] input, params string[] args)
    {
        var start = new ProcessStartInfo("dotnet")
        {
            WorkingDirectory = AppContext.BaseDirectory,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        start.ArgumentList.Add("Petooh.dll");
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
                (1, "Cannot move left of the first cell." or "Cannot move right of the last cell.") => "runtime",
                (1, var message) when Regex.IsMatch(message, @"^(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+\.$") => "syntax",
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

    private static async Task CheckProgram(string code, string output = "", string? error = null)
    {
        var path = Path.GetTempFileName();
        try
        {
            await File.WriteAllTextAsync(path, code);
            var result = await Run(path);
            if (error is null)
                Assert.AreEqual((0, output, ""), result);
            else
                Assert.AreEqual((1, "", error + Environment.NewLine), result);
        }
        finally
        {
            File.Delete(path);
        }
    }

    private static string Repeat(string command, int count) =>
        string.Concat(Enumerable.Repeat(command, count));

    [TestMethod]
    public async Task RepositoryExamplePrintsOnlyPetooh() =>
        Assert.AreEqual((0, "PETOOH", ""), await Run("test.koko"));

    [TestMethod]
    [DataRow("", "")]
    [DataRow("Kukarek", "\0")]
    [DataRow("Ko Kud-ah\nKukarek kudah Kukarek", "\0\u0001")]
    [DataRow("Kudkud Kud Ko Kud Ko kud Kukarek kud Ko Kukarek", "\u0001")]
    public Task CommandsProduceExpectedCharacters(string code, string expected) =>
        CheckProgram(code, expected);

    [TestMethod]
    public Task DecrementWrapsBelowZero() =>
        CheckProgram("kO" + Repeat("Ko", 66) + "Kukarek", "A");

    [TestMethod]
    public Task IncrementWrapsBeforeALoop() =>
        CheckProgram(Repeat("Ko", 256) + "Kud Kukarek kO kud Kukarek", "\0");

    [TestMethod]
    public Task LoopCanEndAtTheLastInstruction() =>
        CheckProgram("Ko Kud Kudah " + Repeat("Ko", 65) + " Kukarek kudah kO kud", "A");

    [TestMethod]
    public Task InnerLoopRunsOnEachOuterIteration() =>
        CheckProgram("KoKo Kud Kudah KoKo Kud Kudah " + Repeat("Ko", 16) +
            " kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek", "A");

    [TestMethod]
    public Task DeepLoopsDoNotUseTheCallStack() =>
        CheckProgram("Ko" + Repeat("Kud", 32_000) + "kO" + Repeat("kud", 32_000) + "Kukarek", "\0");

    [TestMethod]
    public Task LastCellIsUsable() =>
        CheckProgram(Repeat("Kudah", 32_767) + "Ko Kukarek", "\u0001");

    [TestMethod]
    public Task MovingPastTheLastCellFails() =>
        CheckProgram(Repeat("Kudah", 32_768), error: "Cannot move right of the last cell.");

    [TestMethod]
    [DataRow("Kukarek KudKo", "Unmatched Kud at instruction 2.")]
    [DataRow("kud", "Unexpected kud at instruction 1.")]
    [DataRow("KoKuka", "Invalid command at instruction 2.")]
    [DataRow("kudah", "Cannot move left of the first cell.")]
    public Task InvalidProgramsFailWithoutPartialOutput(string code, string error) =>
        CheckProgram(code, error: error);

    [TestMethod]
    public async Task MissingArgumentShowsUsage() =>
        Assert.AreEqual((1, "", Usage + Environment.NewLine), await Run());

    [TestMethod]
    public async Task ExtraArgumentShowsUsage() =>
        Assert.AreEqual((1, "", Usage + Environment.NewLine), await Run("test.koko", "extra"));

    [TestMethod]
    [DataRow("missing.koko")]
    [DataRow(".")]
    public async Task UnreadableFileFails(string path) =>
        Assert.AreEqual((1, "", FileError + Environment.NewLine), await Run(path));
}
