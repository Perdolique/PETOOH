# PETOOH in Go 🐓

Use the [Go](https://go.dev/dl/) version in [go.mod](go.mod). The module uses only the standard library.

Run these commands from the `Go` directory.

```sh
go run ./example ../test.koko
go test -count=1 ./...
```

The rooster prints `PETOOH` without a trailing newline. To feed the [echo chick](../tests/io/echo.koko) a byte, run `printf K | go run ./example ../tests/io/echo.koko` in a POSIX shell. It writes `K`.

The [shared programs](../tests/README.md) live outside the Go module. Use `-count=1` so the chick runs them again after a change instead of returning a cached result.

The CLI reads data from stdin and writes raw bytes to stdout. On failure it reports the error on stderr and exits with code 1.

## Library

Import `github.com/Ky6uk/PETOOH/Go/petooh` to use the interpreter.

```go
func Process(source, input io.Reader, output io.Writer) error
```

`Process` checks the whole `source` before it touches `input` or `output`. The chick starts each run at cell 0 on a fresh [tape of 65,536 bytes](../SPEC.md#execution-model).

`kukarek` reads one byte from `input` or stores zero at the end of input. `Kukarek` writes one byte to `output`. If a read or write fails or the chick steps off either end of the tape, `Process` returns an error. Bytes already written stay in `output`.
