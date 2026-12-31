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

    private static Process StartCli(params string[] args)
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
                (1, var message) when Regex.IsMatch(message, @"^Cannot move (left of the first|right of the last) cell at instruction \d+\.$") => "runtime",
                (1, "Invalid UTF-8 in the program file.") => "syntax",
                (1, var message) when Regex.IsMatch(message, @"^(Invalid command at character|Unmatched [Kk]ud at instruction) \d+\.$") => "syntax",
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

    [TestMethod]
    public async Task RepositoryExamplePrintsPetooh()
    {
        var result = await Run("test.koko");
        Assert.AreEqual((0, "PETOOH", ""), result);
    }

    [TestMethod]
    [DataRow("Kud", "Unmatched Kud")]
    [DataRow("Ko kud", "Unmatched kud")]
    [DataRow("Kudak", "Invalid command")]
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
        AssertError(await Run("test.koko", "--input", "chicks.bin"), "Usage");
        AssertError(await Run("test.koko", "-d", "--input"), "Usage");
    }

    [TestMethod]
    public async Task DebuggerRequiresAnInteractiveTerminal()
    {
        AssertError(await Run("test.koko", "-d"), "terminal");
    }

    [TestMethod]
    public async Task ConsecutiveRunsShareInputAndOutputFilePositions()
    {
        const string echo = "dotnet petooh.dll suite/io/echo.koko";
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
    public async Task DebuggerChecksTheProgramBeforeOpeningTheInputFile()
    {
        AssertError(await Run("suite/syntax/before-input.koko", "-d", "--input", "missing.bin"), "Unmatched Kud");
        AssertError(await Run("suite/io/echo.koko", "-d", "--input", "missing.bin"), "program input");
    }

    [TestMethod]
    public async Task RejectsUtf16EvenWithAByteOrderMark()
    {
        var path = Path.GetTempFileName();
        try
        {
            await File.WriteAllTextAsync(path, "Kukarek", Encoding.Unicode);
            AssertError(await Run(path), "Invalid UTF-8");
        }
        finally
        {
            File.Delete(path);
        }
    }

    private static void AssertError((int ExitCode, string Output, string Error) result, string message)
    {
        Assert.AreEqual(1, result.ExitCode);
        Assert.AreEqual("", result.Output);
        Assert.Contains(message, result.Error);
        Assert.DoesNotContain("Exception", result.Error);
    }
}
