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
            interpreter.Next(Assert.Fail);
        }

        CollectionAssert.AreEqual(new[] { 0, 5, 6, 7, 8, 9, 8, 9 }, steps);
        Assert.AreEqual((byte)0, interpreter.Memory[0]);
    }

    [TestMethod]
    public void MemoryGrowsAndCellsWrapAsBytes()
    {
        var interpreter = new Interpreter();
        interpreter.Load(string.Concat(Enumerable.Repeat("Kudah", 16)) + "kO Kukarek Ko Kukarek");
        var output = new List<string>();
        while (interpreter.Next(output.Add)) { }

        Assert.AreEqual(16, interpreter.MemoryPointer);
        CollectionAssert.AreEqual(new[] { "\u00ff", "\0" }, output);
    }

    [TestMethod]
    public void LoadingAnotherProgramResetsTheDebugger()
    {
        var interpreter = new Interpreter();
        interpreter.Load("Ko Kudah");
        new NormalRunner().Run(interpreter);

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
        var output = new List<string>();
        var steps = 0;
        while (interpreter.Next(output.Add))
            Assert.IsLessThan(50, ++steps);

        CollectionAssert.AreEqual(new[] { "\u0002", "\u0004" }, output);
    }
}
