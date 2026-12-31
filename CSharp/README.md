# C# interpreter for PETOOH 🐓

Use the .NET SDK in [global.json](global.json). Run these commands from `CSharp` in a POSIX shell.

```sh
dotnet run -- ../test.koko
dotnet run --no-build -- ../tests/io/echo.koko < ../tests/io/bytes.in > crow.bin
dotnet test --project tests
```

The rooster signs his name `PETOOH` without a final newline. The [echo chick](../tests/io/echo.koko) reads one byte from standard input with `kukarek` and writes it to standard output with `Kukarek`. Here `crow.bin` gets just `FF` in hex. At the end of input, each read gives the chick zero.

Each run starts at cell 0 on a fresh [tape of 65,536 bytes](../SPEC.md#execution-model). A split call such as `K-o` stops the rooster before it reads or writes anything. A step off either end or a failed read or write stops the run and keeps any bytes already written. Errors go to standard error and the interpreter exits with code 1.

## Release build

```sh
dotnet build -c Release
dotnet run -c Release --no-build -- ../test.koko
```
