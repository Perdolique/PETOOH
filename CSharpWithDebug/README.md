# PETOOH interpreter and debugger

Use the .NET SDK specified in [global.json](global.json).

Run these commands from the `CSharpWithDebug` directory.

## Run

```sh
dotnet run -- ../test.koko
```

The example prints `PETOOH`. To step through it in a terminal, add `-d`.

```sh
dotnet run -- ../test.koko -d
```

The bars mark the next command and the current memory cell.

Press any key to step or to exit after the final command.

## Release build

```sh
dotnet build -c Release
dotnet run -c Release --no-build -- ../test.koko
```

## Tests

```sh
dotnet test --project tests
```
