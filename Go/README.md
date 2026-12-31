# PETOOH in Go

Use the [Go](https://go.dev/dl/) version in [go.mod](go.mod). The module uses only the standard library.

Run these commands from the `Go` directory.

```sh
go run ./example ../test.koko
go test -count=1 ./...
```

The example prints `PETOOH` without a trailing newline.

The [shared programs](../tests/README.md) live outside the Go module. Use `-count=1` so the chick runs them again after a change instead of returning a cached result.

The CLI reports errors on stderr and exits with code 1.

## Library

Import `github.com/Ky6uk/PETOOH/Go/petooh` to use the interpreter.

```go
func Process(r io.Reader, w io.Writer) error
```

`Process` reads and checks the whole program before it runs.

Each `Kukarek` writes one raw byte. Cell values wrap between 0 and 255.

The tape grows to the right. Moving left of the first cell returns an error.
