# PETOOH in Rust 🐓

Use Rust with Cargo. Check `rust-version` in [Cargo.toml](Cargo.toml) for the minimum Rust version this bird needs.

Run these commands from the `Rust` directory.

```sh
cargo build --release --locked
./target/release/koko ../test.koko
cargo test --locked
```

The rooster prints `PETOOH` without a trailing newline. To feed the [echo chick](../tests/io/echo.koko) a byte, run `printf K | ./target/release/koko ../tests/io/echo.koko` in a POSIX shell. It writes `K`.

The rooster checks the whole file before it reads any input. Each run starts at cell 0 on a fresh [tape of 65,536 bytes](../SPEC.md#execution-model). `kukarek` reads one byte from stdin or stores zero at the end of input. `Kukarek` writes one raw byte to stdout.

On failure, `koko` reports the error on stderr and exits with code 1. Bytes already written stay on stdout, even if the chick steps off the tape.
