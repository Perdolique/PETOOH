module PetoohTests

open System
open System.Collections.Generic
open System.Diagnostics
open System.IO
open System.Text
open System.Text.RegularExpressions
open System.Threading.Tasks
open Microsoft.VisualStudio.TestTools.UnitTesting

[<assembly: Parallelize(Scope = ExecutionScope.MethodLevel)>]
do ()

let private evaluate source =
    use output = new MemoryStream()
    source |> Petooh.translate |> Petooh.execute Stream.Null output
    Convert.ToHexString(output.ToArray())

[<TestClass>]
type InterpreterTests() =
    [<TestMethod>]
    [<DataRow("", "")>]
    [<DataRow("Kukarek", "00")>]
    [<DataRow("Ko Kudah Kukarek kudah Kukarek", "0001")>]
    [<DataRow("kO Kukarek Ko Kukarek", "FF00")>]
    [<DataRow("Kudkud Kud Ko Kud Ko kud Kukarek kud Ko Kukarek", "01")>]
    member _.Commands(code: string, expected: string) =
        Assert.AreEqual(expected, evaluate code)

    [<TestMethod>]
    member _.IncrementWrapsBeforeALoop() =
        let code = String.replicate 256 "Ko" + "Kud Kukarek kO kud Kukarek"
        Assert.AreEqual("00", evaluate code)

    [<TestMethod>]
    member _.TapeHasExactly65536Cells() =
        let last = String.replicate 65_535 "Kudah"
        Assert.AreEqual("0001", evaluate (last + "Kukarek Ko Kukarek"))
        Assert.ThrowsExactly<InvalidDataException>(fun () -> evaluate (last + "Kudah") |> ignore) |> ignore

    [<TestMethod>]
    member _.LoopCanEndAtTheLastInstruction() =
        let code = "Ko Kud Kudah " + String.replicate 65 "Ko" + " Kukarek kudah kO kud"
        Assert.AreEqual("41", evaluate code)

    [<TestMethod>]
    member _.InnerLoopRunsOnEachOuterIteration() =
        let code =
            "KoKo Kud Kudah KoKo Kud Kudah "
            + String.replicate 16 "Ko"
            + " kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek"

        Assert.AreEqual("41", evaluate code)

    [<TestMethod>]
    member _.DeepLoopsDoNotUseTheCallStack() =
        let code =
            "Ko"
            + String.replicate 4096 "Kud"
            + "kO"
            + String.replicate 4096 "kud"
            + "Kukarek"

        Assert.AreEqual("00", evaluate code)

    [<TestMethod>]
    member _.EachRunStartsWithEmptyMemory() =
        let commands = Petooh.translate "Ko Kukarek"
        use output = new MemoryStream()
        Petooh.execute Stream.Null output commands
        Petooh.execute Stream.Null output commands
        CollectionAssert.AreEqual([| 1uy; 1uy |], output.ToArray())

    [<TestMethod>]
    member _.NonZeroEmptyLoopRepeatsTheClosingCommand() =
        let interpreter = Petooh.Interpreter(Petooh.translate "Ko Kudkud Kukarek")
        for expected in [ 1; 2; 2; 2 ] do
            Assert.IsTrue(interpreter.Next(Stream.Null, Stream.Null))
            Assert.AreEqual(expected, interpreter.ProgramPointer)

    [<TestMethod>]
    [<DataRow(0)>]
    [<DataRow(-1)>]
    member _.MissingInputFailsOnReadAndKeepsEarlierOutput(handle: int) =
        use input = Petooh.openWindowsStream (nativeint handle) FileAccess.Read
        use output = new MemoryStream()
        let commands = Petooh.translate "Kukarek kukarek Kukarek"
        Assert.ThrowsExactly<IOException>(fun () -> Petooh.execute input output commands) |> ignore
        CollectionAssert.AreEqual([| 0uy |], output.ToArray())

    [<TestMethod>]
    [<DataRow(0)>]
    [<DataRow(-1)>]
    member _.MissingOutputFailsOnWriteBeforeTheNextRead(handle: int) =
        use input = new MemoryStream([| 0x4Buy |])
        use output = Petooh.openWindowsStream (nativeint handle) FileAccess.Write
        let commands = Petooh.translate "Kukarek kukarek"
        Assert.ThrowsExactly<IOException>(fun () -> Petooh.execute input output commands) |> ignore
        Assert.AreEqual(0L, input.Position)

let private startCli args =
    let start = ProcessStartInfo("dotnet")
    start.WorkingDirectory <- AppContext.BaseDirectory
    start.RedirectStandardInput <- true
    start.RedirectStandardOutput <- true
    start.RedirectStandardError <- true
    start.ArgumentList.Add("Petooh.dll")
    for arg in args do
        start.ArgumentList.Add(arg)
    Process.Start(start)

let private runBytes (input: byte array option) args =
    task {
        use child = startCli args
        use output = new MemoryStream()
        let copy = child.StandardOutput.BaseStream.CopyToAsync(output)
        let error = child.StandardError.ReadToEndAsync()

        let sendInput =
            task {
                match input with
                | None -> ()
                | Some data ->
                    do! child.StandardInput.BaseStream.WriteAsync(data, 0, data.Length)
                    child.StandardInput.Close()
            }

        try
            let work = Task.WhenAll(sendInput, child.WaitForExitAsync(), copy, error)
            do! work.WaitAsync(TimeSpan.FromSeconds(10.))
        finally
            if not child.HasExited then
                child.Kill()

        let! stderr = error
        return child.ExitCode, output.ToArray(), stderr
    }

let private run args =
    task {
        let! code, output, error = runBytes (Some [||]) args
        return code, Encoding.UTF8.GetString(output), error
    }

let private checkError args message : Task =
    task {
        let! result = run args
        Assert.AreEqual((1, "", message + Environment.NewLine), result)
    }

[<TestClass>]
type CommandLineTests() =
    [<TestMethod>]
    member _.SharedPrograms() : Task =
        task {
            let suite = Path.Combine(AppContext.BaseDirectory, "suite")
            let result = @"((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))$"
            let seen = HashSet<string>()
            let unexpected = ResizeArray<string>()

            for line in File.ReadLines(Path.Combine(suite, "cases.txt")) do
                let row = Regex.Match(line, @"^([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) " + result)
                Assert.IsTrue(row.Success, line)
                let name = row.Groups[1].Value
                let input = row.Groups[2].Value
                let expected = row.Groups[3].Value
                Assert.IsTrue(seen.Add(name), $"Duplicate case: {name}")

                let data = if input = "-" then [||] else File.ReadAllBytes(Path.Combine(suite, input))
                let! code, output, error = runBytes (Some data) [ Path.Combine(suite, name + ".koko") ]
                let status =
                    match code, error.TrimEnd('\r', '\n') with
                    | 0, "" -> "ok"
                    | 1, ("Cannot move left of the first cell." | "Cannot move right of the last cell.") -> "runtime"
                    | 1, "Invalid UTF-8 in the program file." -> "syntax"
                    | 1, message when Regex.IsMatch(message, @"^(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+\.$") -> "syntax"
                    | _ -> failwith $"{name}: CLI failed ({code}): {error}"

                let bytes = if output.Length = 0 then "-" else Convert.ToHexString(output)
                let actual = status + " " + bytes
                let detail = $"{name}: expected {expected}, got {actual}"
                Console.WriteLine(detail)
                if actual <> expected then unexpected.Add(detail)

            Assert.IsTrue(seen.Count > 0, "Empty PETOOH test suite")
            match Environment.GetEnvironmentVariable("PETOOH_REPORT") with
            | null -> ()
            | path -> File.WriteAllText(path, $"{seen.Count - unexpected.Count} {seen.Count}\n")

            Assert.AreEqual(0, unexpected.Count, String.Join(Environment.NewLine, unexpected))
        }

    [<TestMethod>]
    member _.ConsecutiveRunsShareInputAndOutputFilePositions() : Task =
        task {
            let echo = "dotnet Petooh.dll suite/io/echo.koko"
            let file = Path.GetRandomFileName()
            let path = Path.Combine(AppContext.BaseDirectory, file)
            let windows = OperatingSystem.IsWindows()
            let start = ProcessStartInfo(if windows then "cmd.exe" else "/bin/sh")
            start.WorkingDirectory <- AppContext.BaseDirectory
            if windows then start.ArgumentList.Add("/d")
            start.ArgumentList.Add(if windows then "/c" else "-c")
            start.ArgumentList.Add($"({echo} && {echo}) < suite/io/ka.in > {file}")

            use child = Process.Start(start)
            try
                do! child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(10.))
                Assert.AreEqual(0, child.ExitCode)
                CollectionAssert.AreEqual([| 0x4Buy; 0x41uy |], File.ReadAllBytes(path))
            finally
                if not child.HasExited then child.Kill(entireProcessTree = true)
                File.Delete(path)
        }

    [<TestMethod>]
    member _.OutputFailureStopsBeforeTheNextRead() : Task =
        task {
            use child = startCli [ "suite/io/repeat.koko" ]
            try
                child.StandardOutput.Close()
                child.StandardInput.BaseStream.WriteByte(0x4Buy)
                child.StandardInput.BaseStream.Flush()
                do! child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(10.))
                Assert.AreEqual(1, child.ExitCode)
                Assert.AreEqual("Cannot read the program input or write the output." + Environment.NewLine, child.StandardError.ReadToEnd())
            finally
                if not child.HasExited then
                    child.Kill()
        }

    [<TestMethod>]
    member _.SyntaxErrorDoesNotWaitForInput() : Task =
        task {
            let! code, output, error = runBytes None [ "suite/syntax/before-input.koko" ]
            Assert.AreEqual(1, code)
            Assert.AreEqual(0, output.Length)
            Assert.Contains("Unmatched Kud", error)
        }

    [<TestMethod>]
    member _.RejectsUtf16EvenWithAByteOrderMark() : Task =
        task {
            let path = Path.GetTempFileName()
            try
                File.WriteAllText(path, "Kukarek", Encoding.Unicode)
                do! checkError [ path ] "Invalid UTF-8 in the program file."
            finally
                File.Delete(path)
        }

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
