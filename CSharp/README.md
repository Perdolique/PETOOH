# C# interpreter for PETOOH

Use the [.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0).

Run these commands from the `CSharp` directory.

```sh
dotnet run -- ../test.koko
dotnet test --project tests
```

The example prints `PETOOH` without a trailing newline and exits immediately.

The pointer starts at the first of 32,768 byte cells.

The interpreter reports errors on stderr and exits with code 1.

## Release build

```sh
dotnet build -c Release
dotnet bin/Release/net11.0/Petooh.dll ../test.koko
```
