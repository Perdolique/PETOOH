using petooh;

[assembly: Parallelize(Scope = ExecutionScope.MethodLevel)]

[TestClass]
public sealed class InterpreterTests
{
    [TestMethod]
    public void ParserDistinguishesLoopsFromPointerMoves()
    {
        var commands = Parser.ToLexemes("Kud-Kudah\nkudah Ko kO Kukarek kud");

        CollectionAssert.AreEqual(
            new[] { "Kud", "Kudah", "kudah", "Ko", "kO", "Kukarek", "kud" }, commands);
    }

    [TestMethod]
    public void LoadedCommandsCannotBeChangedAfterLoopsAreMatched()
    {
        var interpreter = new Interpreter();
        interpreter.Load("Ko Kud Kukarek kud");

        var commands = (IList<string>)interpreter.Lexemes;
        Assert.ThrowsExactly<NotSupportedException>(() => commands[0] = "Kud");
    }

    [TestMethod]
    public void DebugStepsSkipNestedLoopsAndReturnToTheFirstInstructionInTheBody()
    {
        var interpreter = new Interpreter();
        interpreter.Load("Kud Kud Ko kud kud Ko Ko Kud kO kud");
        var steps = new List<int>();
        while (interpreter.ProgramPointer < interpreter.Lexemes.Count)
        {
            steps.Add(interpreter.ProgramPointer);
            Assert.IsLessThan(12, steps.Count);
            interpreter.Next(Stream.Null, Stream.Null);
        }

        CollectionAssert.AreEqual(new[] { 0, 5, 6, 7, 8, 9, 8, 9 }, steps);
        Assert.AreEqual((byte)0, interpreter.Memory[0]);
    }

    [TestMethod]
    public void LastCellWrapsAsAByte()
    {
        var interpreter = new Interpreter();
        interpreter.Load(string.Concat(Enumerable.Repeat("Kudah", 65_535)) + "kO Kukarek Ko Kukarek");
        using var output = new MemoryStream();
        while (interpreter.Next(Stream.Null, output)) { }

        Assert.AreEqual(65_536, interpreter.Memory.Count);
        Assert.AreEqual(65_535, interpreter.MemoryPointer);
        CollectionAssert.AreEqual(new byte[] { 0xFF, 0 }, output.ToArray());
    }

    [TestMethod]
    public void LoadingAnotherProgramResetsTheDebugger()
    {
        var interpreter = new Interpreter();
        interpreter.Load("Ko Kudah");
        new NormalRunner().Run(interpreter, Stream.Null);

        interpreter.Load("Ko");

        Assert.AreEqual(0, interpreter.ProgramPointer);
        Assert.AreEqual(0, interpreter.MemoryPointer);
        Assert.AreEqual((byte)0, interpreter.Memory[0]);
    }

    [TestMethod]
    public void NestedLoopsCanPrintAtTheEndOfInput()
    {
        var interpreter = new Interpreter();
        interpreter.Load("""
            Ko Ko Kud
                Kudah Ko Ko Kud Kudah Ko kudah kO kud
                kudah kO Kudah Kudah Kukarek kudah kudah
            kud
            """);
        using var output = new MemoryStream();
        var steps = 0;
        while (interpreter.Next(Stream.Null, output))
            Assert.IsLessThan(50, ++steps);

        CollectionAssert.AreEqual(new byte[] { 2, 4 }, output.ToArray());
    }

    [TestMethod]
    [DataRow(true)]
    [DataRow(false)]
    public void DebuggerKeepsStepKeysSeparateFromProgramBytes(bool withInput)
    {
        var interpreter = new Interpreter();
        interpreter.Load("Kudah kukarek Kukarek kukarek Kukarek Kudah Kudah Kudah");
        var path = withInput ? Path.GetTempFileName() : null;
        using var display = new StringWriter();
        using var output = new MemoryStream();
        var keys = new Queue<char>("Kudah!!!!");
        var runner = new DebugRunner(path, display, () => keys.Dequeue());

        try
        {
            if (path is not null)
                File.WriteAllBytes(path, [0xFF]);
            runner.Run(interpreter, output);
        }
        finally
        {
            if (path is not null)
                File.Delete(path);
        }

        Assert.IsEmpty(keys);
        var expected = withInput ? (byte)0xFF : (byte)0;
        CollectionAssert.AreEqual(new byte[] { expected, 0 }, output.ToArray());
        var trace = display.ToString();
        Assert.Contains("cell 0, memory [0..3]: |0|", trace);
        Assert.Contains($"cell 1, memory [0..4]: 0 |{expected}|", trace);
        Assert.Contains("cell 4, memory [1..7]: 0 0 0 |0| 0 0 0", trace);
        Assert.Contains("|kukarek| Kukarek", trace);
        Assert.Contains("kukarek |Kukarek|", trace);
        Assert.Contains($"Wrote {expected:X2}.", trace);
        Assert.Contains("Wrote 00.", trace);
    }

    [TestMethod]
    [DataRow(0)]
    [DataRow(-1)]
    public void MissingInputFailsOnReadAndKeepsEarlierOutput(int handle)
    {
        var interpreter = new Interpreter();
        interpreter.Load("Kukarek kukarek");
        using var input = StandardIO.OpenWindows(handle, FileAccess.Read);
        using var output = new MemoryStream();

        Assert.IsTrue(interpreter.Next(input, output));
        Assert.ThrowsExactly<IOException>(() => interpreter.Next(input, output));
        CollectionAssert.AreEqual(new byte[] { 0 }, output.ToArray());
    }

    [TestMethod]
    [DataRow(0)]
    [DataRow(-1)]
    public void MissingOutputFailsOnWriteBeforeTheNextRead(int handle)
    {
        var interpreter = new Interpreter();
        interpreter.Load("Kukarek kukarek");
        using var input = new MemoryStream([0x4B]);
        using var output = StandardIO.OpenWindows(handle, FileAccess.Write);

        Assert.ThrowsExactly<IOException>(() => interpreter.Next(input, output));
        Assert.AreEqual(0L, input.Position);
    }

    [TestMethod]
    public void NonZeroEmptyLoopRepeatsTheClosingCommand()
    {
        var interpreter = new Interpreter();
        interpreter.Load("Ko Kudkud Kukarek");

        foreach (var expected in new[] { 1, 2, 2, 2 })
        {
            Assert.IsTrue(interpreter.Next(Stream.Null, Stream.Null));
            Assert.AreEqual(expected, interpreter.ProgramPointer);
        }
    }
}
