# PETOOH interpreter and debugger 🐓

Use the .NET SDK in [global.json](global.json). Run these commands from `CSharpWithDebug` in a POSIX shell.

## Run

```sh
dotnet run -- ../test.koko
dotnet run --no-build -- ../tests/io/echo.koko < ../tests/io/bytes.in > crow.bin
```

The rooster signs his name `PETOOH` without a final newline. The [echo chick](../tests/io/echo.koko) reads one byte from standard input with `kukarek` and writes it to standard output with `Kukarek`. Here `crow.bin` gets just `FF` in hex.

## Step through the coop

```sh
printf '\377' > chicks.bin
dotnet run --no-build -- ../tests/io/echo.koko -d --input chicks.bin > crow.bin
```

Press any key in the terminal to take one step. Press once more after the last command to exit. The bars mark the next command and the current cell among its neighbours on the [65,536-byte tape](../SPEC.md#execution-model). The debugger shows each byte the rooster writes in hex. The display goes to standard error, so `crow.bin` still gets just `FF`.

With `-d`, the keyboard controls the steps. The chick takes its bytes from the file after `--input`. Leave out `--input chicks.bin` for an empty feed. Each read at the end of input gives zero, so the echo chick writes `00`. An unreadable file is an error.

Both modes check the whole program before reading any data. A step off the tape or a failed read or write stops the run and keeps any bytes already written. Errors go to standard error and the interpreter exits with code 1.

## Release build

```sh
dotnet build -c Release
dotnet run -c Release --no-build -- ../test.koko
```

## Tests

```sh
dotnet test --project tests
```
