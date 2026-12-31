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

    private static Process StartCli(params string[] args)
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

        return Process.Start(start)!;
    }

    private static async Task<(int ExitCode, byte[] Output, string Error)> RunBytes(byte[]? input, params string[] args)
    {
        using var process = StartCli(args);
        using var output = new MemoryStream();
        var copy = process.StandardOutput.BaseStream.CopyToAsync(output);
        var error = process.StandardError.ReadToEndAsync();
        async Task SendInput()
        {
            if (input is null)
                return;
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
        var seen = new HashSet<string>();
        var unexpected = new List<string>();
        foreach (var line in File.ReadLines(Path.Combine(suite, "cases.txt")))
        {
            var row = Regex.Match(line, @"^([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) " + result + "$");
            Assert.IsTrue(row.Success, line);
            var name = row.Groups[1].Value;
            var input = row.Groups[2].Value;
            var expected = row.Groups[3].Value;
            Assert.IsTrue(seen.Add(name), $"Duplicate case: {name}");

            byte[] data = input == "-" ? [] : await File.ReadAllBytesAsync(Path.Combine(suite, input));
            var (code, output, error) = await RunBytes(data, Path.Combine(suite, name + ".koko"));
            var status = (code, error.TrimEnd('\r', '\n')) switch
            {
                (0, "") => "ok",
                (1, "Cannot move left of the first cell." or "Cannot move right of the last cell.") => "runtime",
                (1, "Invalid UTF-8 in the program file.") => "syntax",
                (1, var message) when Regex.IsMatch(message, @"^(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+\.$") => "syntax",
                _ => throw new AssertFailedException($"{name}: CLI failed ({code}): {error}")
            };
            var actual = status + " " + (output.Length == 0 ? "-" : Convert.ToHexString(output));
            var detail = $"{name}: expected {expected}, got {actual}";
            Console.WriteLine(detail);
            if (actual != expected)
                unexpected.Add(detail);
        }

        Assert.IsNotEmpty(seen, "Empty PETOOH test suite");
        if (Environment.GetEnvironmentVariable("PETOOH_REPORT") is { } report)
            await File.WriteAllTextAsync(report, $"{seen.Count - unexpected.Count} {seen.Count}\n");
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
    [DataRow("Ko Kudah\nKukarek kudah Kukarek", "\0\u0001")]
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
        CheckProgram(Repeat("Kudah", 65_535) + "Ko Kukarek", "\u0001");

    [TestMethod]
    public Task MovingPastTheLastCellFails() =>
        CheckProgram(Repeat("Kudah", 65_536), error: "Cannot move right of the last cell.");

    [TestMethod]
    public async Task ConsecutiveRunsShareInputAndOutputFilePositions()
    {
        const string echo = "dotnet Petooh.dll suite/io/echo.koko";
        var file = Path.GetRandomFileName();
        var path = Path.Combine(AppContext.BaseDirectory, file);
        var windows = OperatingSystem.IsWindows();
        var start = new ProcessStartInfo(windows ? "cmd.exe" : "/bin/sh")
        {
            WorkingDirectory = AppContext.BaseDirectory
        };
        if (windows)
            start.ArgumentList.Add("/d");
        start.ArgumentList.Add(windows ? "/c" : "-c");
        start.ArgumentList.Add($"({echo} && {echo}) < suite/io/ka.in > {file}");

        using var child = Process.Start(start)!;
        try
        {
            await child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(10));
            Assert.AreEqual(0, child.ExitCode);
            CollectionAssert.AreEqual(new byte[] { 0x4B, 0x41 }, await File.ReadAllBytesAsync(path));
        }
        finally
        {
            if (!child.HasExited)
                child.Kill(entireProcessTree: true);
            File.Delete(path);
        }
    }

    [TestMethod]
    public async Task BrokenPipeStopsBeforeTheNextRead()
    {
        using var child = StartCli("suite/io/repeat.koko");
        try
        {
            child.StandardOutput.Close();
            child.StandardInput.BaseStream.WriteByte(0x4B);
            child.StandardInput.BaseStream.Flush();
            await child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(10));
            Assert.AreEqual(1, child.ExitCode);
            Assert.AreEqual("Cannot read the program input or write the output." + Environment.NewLine,
                await child.StandardError.ReadToEndAsync());
        }
        finally
        {
            if (!child.HasExited)
                child.Kill();
        }
    }

    [TestMethod]
    public async Task SyntaxErrorDoesNotWaitForInput()
    {
        var (code, output, error) = await RunBytes(null, "suite/syntax/before-input.koko");
        Assert.AreEqual(1, code);
        Assert.IsEmpty(output);
        Assert.Contains("Unmatched Kud", error);
    }

    [TestMethod]
    public async Task RejectsUtf16EvenWithAByteOrderMark()
    {
        var path = Path.GetTempFileName();
        try
        {
            await File.WriteAllTextAsync(path, "Kukarek", Encoding.Unicode);
            Assert.AreEqual((1, "", "Invalid UTF-8 in the program file." + Environment.NewLine), await Run(path));
        }
        finally
        {
            File.Delete(path);
        }
    }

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
