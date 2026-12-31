// PETOOH interpreter in F#
// Author: Kirill Smirenko, St. Petersburg State University

module Petooh

open System
open System.Collections.Generic
open System.IO
open System.Runtime.InteropServices
open System.Text
open Microsoft.Win32.SafeHandles

[<Struct>]
type Instruction =
    | Increment
    | Decrement
    | MoveRight
    | MoveLeft
    | Output
    | Input
    | JumpIfZero of afterLoop: int
    | JumpIfNonzero of loopBody: int

let translate (source: string) =
    let program = ResizeArray<Instruction>()
    let openings = Stack<int>()
    let mutable offset = if source.StartsWith('\uFEFF') then 1 else 0

    let tryConsume (command: string) =
        if source.AsSpan(offset).StartsWith(command.AsSpan(), StringComparison.Ordinal) then
            offset <- offset + command.Length
            true
        else
            false

    while offset < source.Length do
        if " \t\r\n-".Contains(source[offset]) then
            offset <- offset + 1
        elif tryConsume "Ko" then
            program.Add Increment
        elif tryConsume "kO" then
            program.Add Decrement
        elif tryConsume "Kudah" then
            program.Add MoveRight
        elif tryConsume "kudah" then
            program.Add MoveLeft
        elif tryConsume "Kukarek" then
            program.Add Output
        elif tryConsume "kukarek" then
            program.Add Input
        elif tryConsume "Kud" then
            openings.Push program.Count
            program.Add(JumpIfZero 0)
        elif tryConsume "kud" then
            match openings.TryPop() with
            | true, start ->
                program[start] <- JumpIfZero(program.Count + 1)
                program.Add(JumpIfNonzero(start + 1))
            | false, _ -> raise (InvalidDataException($"Unexpected kud at instruction {program.Count + 1}."))
        else
            raise (InvalidDataException($"Invalid command at instruction {program.Count + 1}."))

    if openings.Count > 0 then
        raise (InvalidDataException($"Unmatched Kud at instruction {openings.Peek() + 1}."))

    program.ToArray()

type Interpreter(commands: Instruction array) =
    let memory = Array.zeroCreate<byte> 65_536
    let mutable pointer = 0
    let mutable pc = 0

    member _.ProgramPointer = pc

    member _.Next(input: Stream, output: Stream) =
        if pc < commands.Length then
            let command = commands[pc]
            pc <- pc + 1

            match command with
            | Increment -> memory[pointer] <- memory[pointer] + 1uy
            | Decrement -> memory[pointer] <- memory[pointer] - 1uy
            | MoveRight ->
                if pointer = memory.Length - 1 then
                    raise (InvalidDataException("Cannot move right of the last cell."))
                pointer <- pointer + 1
            | MoveLeft ->
                if pointer = 0 then
                    raise (InvalidDataException("Cannot move left of the first cell."))
                pointer <- pointer - 1
            | Output -> output.WriteByte(memory[pointer])
            | Input -> memory[pointer] <- byte (max 0 (input.ReadByte()))
            | JumpIfZero afterLoop ->
                if memory[pointer] = 0uy then
                    pc <- afterLoop
            | JumpIfNonzero loopBody ->
                if memory[pointer] <> 0uy then
                    pc <- loopBody

        pc < commands.Length

let execute input output commands =
    let interpreter = Interpreter(commands)
    while interpreter.Next(input, output) do
        ()

[<DllImport("kernel32.dll")>]
extern nativeint private GetStdHandle(int handle)

let internal openWindowsStream handle access =
    if handle = 0n || handle = -1n then
        { new Stream() with
            override _.CanRead = false
            override _.CanWrite = false
            override _.CanSeek = false
            override _.Length = raise (NotSupportedException())
            override _.Position
                with get () = raise (NotSupportedException())
                and set _ = raise (NotSupportedException())
            override _.Flush() = ()
            override _.Seek(_, _) = raise (NotSupportedException())
            override _.SetLength(_) = raise (NotSupportedException())
            override _.Read(_, _, _) = raise (IOException("Missing standard input."))
            override _.Write(_, _, _) = raise (IOException("Missing standard output.")) }
    else
        new FileStream(new SafeFileHandle(handle, ownsHandle = false), access, bufferSize = 1) :> Stream

let private openStandardStream windowsHandle unixDescriptor access =
    if OperatingSystem.IsWindows() then
        openWindowsStream (GetStdHandle(windowsHandle)) access
    else
        // Unix FileStream keeps its own file position. Console streams hide broken pipes.
        let file = new FileStream(new SafeFileHandle(unixDescriptor, ownsHandle = false), access, bufferSize = 1)
        if not file.CanSeek then
            file :> Stream
        else
            file.Dispose()
            if access = FileAccess.Read then Console.OpenStandardInput() else Console.OpenStandardOutput()

let private run commands =
    try
        use input = openStandardStream -10 0n FileAccess.Read
        use output = openStandardStream -11 1n FileAccess.Write
        execute input output commands
        0
    with
    | :? IOException
    | :? UnauthorizedAccessException
    | :? ArgumentException
    | :? NotSupportedException ->
        eprintfn "Cannot read the program input or write the output."
        1

[<EntryPoint>]
let main args =
    match args with
    | [| path |] when not (String.IsNullOrEmpty path) ->
        try
            File.ReadAllBytes(path)
            |> UTF8Encoding(false, true).GetString
            |> translate
            |> run
        with
        | :? InvalidDataException as error ->
            eprintfn "%s" error.Message
            1
        | :? DecoderFallbackException ->
            eprintfn "Invalid UTF-8 in the program file."
            1
        | :? IOException
        | :? UnauthorizedAccessException
        | :? ArgumentException
        | :? NotSupportedException ->
            eprintfn "Cannot read the program file. Check the path and permissions."
            1
    | _ ->
        eprintfn "Usage: dotnet Petooh.dll <file.koko>"
        1
