using System.Diagnostics;
using petooh;

[TestClass]
public sealed class CommandLineTests
{
    private static async Task<(int ExitCode, string Output, string Error)> Run(params string[] args)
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
        process.StandardInput.Close();
        var output = process.StandardOutput.ReadToEndAsync();
        var error = process.StandardError.ReadToEndAsync();
        try
        {
            await process.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(10));
        }
        finally
        {
            if (!process.HasExited)
                process.Kill();
        }
        return (process.ExitCode, await output, await error);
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
