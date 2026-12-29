module PetoohTests

open System
open System.Diagnostics
open System.IO
open System.Text
open System.Threading.Tasks
open Microsoft.VisualStudio.TestTools.UnitTesting

[<assembly: Parallelize(Scope = ExecutionScope.MethodLevel)>]
do ()

let private evaluate source =
    let output = StringBuilder()

    source
    |> Petooh.translate
    |> Petooh.execute (fun text -> output.Append(text) |> ignore)

    output.ToString()

[<TestClass>]
type InterpreterTests() =
    [<TestMethod>]
    [<DataRow("", "")>]
    [<DataRow("Kukarek", "\000")>]
    [<DataRow("K-o 🐓 Ko # comment\nKukarek", "\001")>]
    [<DataRow("Ko Kudah Kukarek kudah Kukarek", "\000\001")>]
    [<DataRow("kO Kukarek Ko Kukarek", "\u00ff\000")>]
    [<DataRow("Kudkud Kud Ko Kud Ko kud Kukarek kud Ko Kukarek", "\001")>]
    member _.Commands(code: string, expected: string) =
        Assert.AreEqual(expected, evaluate code)

    [<TestMethod>]
    member _.AllByteValues() =
        let expected = String.init 256 (char >> string)
        Assert.AreEqual(expected, evaluate (String.replicate 256 "KukarekKo"))

    [<TestMethod>]
    member _.IncrementWrapsBeforeALoop() =
        let code = String.replicate 256 "Ko" + "Kud Kukarek kO kud Kukarek"
        Assert.AreEqual("\000", evaluate code)

    [<TestMethod>]
    member _.PointerWrapsInBothDirections() =
        let code = "Ko kudah Kukarek KoKo Kudah Kukarek kudah Kukarek"
        Assert.AreEqual("\000\001\002", evaluate code)

    [<TestMethod>]
    member _.TapeHasExactly65536Cells() =
        let half = String.replicate 32_768 "Kudah"
        let code = "Ko" + half + "Kukarek" + half + "Kukarek"
        Assert.AreEqual("\000\001", evaluate code)

    [<TestMethod>]
    member _.LoopCanEndAtTheLastInstruction() =
        let code = "Ko Kud Kudah " + String.replicate 65 "Ko" + " Kukarek kudah kO kud"
        Assert.AreEqual("A", evaluate code)

    [<TestMethod>]
    member _.InnerLoopRunsOnEachOuterIteration() =
        let code =
            "KoKo Kud Kudah KoKo Kud Kudah "
            + String.replicate 16 "Ko"
            + " kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek"

        Assert.AreEqual("A", evaluate code)

    [<TestMethod>]
    member _.DeepLoopsDoNotUseTheCallStack() =
        let code =
            "Ko"
            + String.replicate 4096 "Kud"
            + "kO"
            + String.replicate 4096 "kud"
            + "Kukarek"

        Assert.AreEqual("\000", evaluate code)

    [<TestMethod>]
    member _.EachRunStartsWithEmptyMemory() =
        let commands = Petooh.translate "Ko Kukarek"
        let output = ResizeArray<string>()
        Petooh.execute output.Add commands
        Petooh.execute output.Add commands
        CollectionAssert.AreEqual([| "\001"; "\001" |], output.ToArray())

let private run args =
    task {
        let start = ProcessStartInfo("dotnet")
        start.WorkingDirectory <- AppContext.BaseDirectory
        start.RedirectStandardInput <- true
        start.RedirectStandardOutput <- true
        start.RedirectStandardError <- true
        start.ArgumentList.Add("Petooh.dll")

        for arg in args do
            start.ArgumentList.Add(arg)

        use child = Process.Start(start)
        child.StandardInput.Close()
        let output = child.StandardOutput.ReadToEndAsync()
        let error = child.StandardError.ReadToEndAsync()

        try
            do! child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(10.))
        finally
            if not child.HasExited then
                child.Kill()

        let! stdout = output
        let! stderr = error
        return child.ExitCode, stdout, stderr
    }

let private checkError args message : Task =
    task {
        let! result = run args
        Assert.AreEqual((1, "", message + Environment.NewLine), result)
    }

[<TestClass>]
type CommandLineTests() =
    [<TestMethod; DoNotParallelize>]
    member _.OutputFailureIsNotReportedAsAFileError() =
        let output = Console.Out
        let error = Console.Error
        use broken =
            { new StringWriter() with
                override _.Write(_: string) : unit = raise (IOException("Disk full")) }
        use messages = new StringWriter()
        let path = Path.Combine(AppContext.BaseDirectory, "test.koko")

        try
            Console.SetOut broken
            Console.SetError messages
            Assert.AreEqual(1, Petooh.main [| path |])
            Assert.AreEqual("Cannot write the program output." + Environment.NewLine, messages.ToString())
        finally
            Console.SetOut output
            Console.SetError error

    [<TestMethod>]
    member _.RepositoryExample() : Task =
        task {
            let! result = run [ "test.koko" ]
            Assert.AreEqual((0, "PETOOH", ""), result)
        }

    [<TestMethod>]
    [<DataRow("Kukarek KudKo", "Unmatched Kud at instruction 2.")>]
    [<DataRow("kud", "Unexpected kud at instruction 1.")>]
    member _.UnmatchedLoopsFailBeforeOutput(code: string, message: string) : Task =
        task {
            let path = Path.GetTempFileName()

            try
                File.WriteAllText(path, code)
                do! checkError [ path ] message
            finally
                File.Delete(path)
        }

    [<TestMethod>]
    member _.MissingArgument() =
        checkError [] "Usage: dotnet Petooh.dll <file.koko>"

    [<TestMethod>]
    member _.ExtraArgument() =
        checkError [ "test.koko"; "extra" ] "Usage: dotnet Petooh.dll <file.koko>"

    [<TestMethod>]
    [<DataRow("missing.koko")>]
    [<DataRow(".")>]
    member _.UnreadableFile(path: string) =
        checkError [ path ] "Cannot read the program file. Check the path and permissions."
