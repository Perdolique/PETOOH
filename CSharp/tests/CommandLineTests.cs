using System.Diagnostics;

[assembly: Parallelize(Scope = ExecutionScope.MethodLevel)]

[TestClass]
public sealed class CommandLineTests
{
    private const string Usage = "Usage: dotnet Petooh.dll <file.koko>";
    private const string FileError = "Cannot read the program file. Check the path and permissions.";

    private static async Task<(int ExitCode, string Output, string Error)> Run(params string[] args)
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
