[TestClass]
public sealed class InterpreterTests
{
    [TestMethod]
    [DataRow(0)]
    [DataRow(-1)]
    public void MissingInputFailsOnReadAndKeepsEarlierOutput(int handle)
    {
        var interpreter = new Petooh.Petooh("Kukarek kukarek");
        using var input = Petooh.StandardIO.OpenWindows(handle, FileAccess.Read);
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
        var interpreter = new Petooh.Petooh("Kukarek kukarek");
        using var input = new MemoryStream([0x4B]);
        using var output = Petooh.StandardIO.OpenWindows(handle, FileAccess.Write);

        Assert.ThrowsExactly<IOException>(() => interpreter.Next(input, output));
        Assert.AreEqual(0L, input.Position);
    }

    [TestMethod]
    public void NonZeroEmptyLoopRepeatsTheClosingCommand()
    {
        var interpreter = new Petooh.Petooh("Ko Kudkud Kukarek");

        foreach (var expected in new[] { 1, 2, 2, 2 })
        {
            Assert.IsTrue(interpreter.Next(Stream.Null, Stream.Null));
            Assert.AreEqual(expected, interpreter.ProgramPointer);
        }
    }
}
