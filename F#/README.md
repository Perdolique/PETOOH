# F# interpreter for PETOOH

Use the .NET SDK specified in [global.json](global.json).

Run these commands from the `F#` directory.

```sh
dotnet run -- ../test.koko
dotnet test --project tests
```

The example prints `PETOOH` without a trailing newline.

The pointer starts at the first of 65,536 byte cells and wraps at both ends.

Text between commands is ignored. For example, `K-o` does nothing.

The interpreter reports errors on stderr and exits with code 1.

## Release build

```sh
dotnet build -c Release
dotnet run -c Release --no-build -- ../test.koko
```
