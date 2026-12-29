// PETOOH interpreter in F#
// Author: Kirill Smirenko, St. Petersburg State University

module Petooh

open System
open System.Collections.Generic
open System.IO

[<Struct>]
type Instruction =
    | Increment
    | Decrement
    | MoveRight
    | MoveLeft
    | Output
    | JumpIfZero of afterLoop: int
    | JumpIfNonzero of loopBody: int

let translate (source: string) =
    let program = ResizeArray<Instruction>()
    let openings = Stack<int>()
    let mutable offset = 0

    let tryConsume (command: string) =
        if source.AsSpan(offset).StartsWith(command.AsSpan(), StringComparison.Ordinal) then
            offset <- offset + command.Length
            true
        else
            false

    while offset < source.Length do
        if tryConsume "Ko" then
            program.Add Increment
        elif tryConsume "kO" then
            program.Add Decrement
        elif tryConsume "Kudah" then
            program.Add MoveRight
        elif tryConsume "kudah" then
            program.Add MoveLeft
        elif tryConsume "Kukarek" then
            program.Add Output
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
            offset <- offset + 1

    if openings.Count > 0 then
        raise (InvalidDataException($"Unmatched Kud at instruction {openings.Peek() + 1}."))

    program.ToArray()

let execute (print: string -> unit) (commands: Instruction array) =
    let memory = Array.zeroCreate<byte> 65_536
    let mutable pointer = 0
    let mutable pc = 0

    while pc < commands.Length do
        let command = commands[pc]
        pc <- pc + 1

        match command with
        | Increment -> memory[pointer] <- memory[pointer] + 1uy
        | Decrement -> memory[pointer] <- memory[pointer] - 1uy
        | MoveRight -> pointer <- (pointer + 1) % memory.Length
        | MoveLeft -> pointer <- (pointer + memory.Length - 1) % memory.Length
        | Output -> print (string (char memory[pointer]))
        | JumpIfZero afterLoop ->
            if memory[pointer] = 0uy then
                pc <- afterLoop
        | JumpIfNonzero loopBody ->
            if memory[pointer] <> 0uy then
                pc <- loopBody

exception private OutputError of IOException

let interpret print filename =
    let program = File.ReadAllText(filename) |> translate

    try
        execute print program
    with :? IOException as error ->
        raise (OutputError error)

[<EntryPoint>]
let main args =
    match args with
    | [| path |] when not (String.IsNullOrEmpty path) ->
        try
            interpret stdout.Write path
            0
        with
        | :? InvalidDataException as error ->
            eprintfn "%s" error.Message
            1
        | OutputError _ ->
            eprintfn "Cannot write the program output."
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
