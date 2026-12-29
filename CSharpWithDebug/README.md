# PETOOH interpreter and debugger

Install the [.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0).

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
dotnet bin/Release/net11.0/petooh.dll ../test.koko
```

## Tests

```sh
dotnet test --project tests
```
