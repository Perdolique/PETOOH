# PETOOH in Rust 🐓

Use Rust with Cargo. Check `rust-version` in [Cargo.toml](Cargo.toml) for the minimum Rust version this bird needs.

Run these commands from the `Rust` directory.

```sh
cargo build --release --locked
./target/release/koko ../test.koko
cargo test --locked
```

The rooster prints `PETOOH`. To run another program with the same build, pass its path to `target/release/koko`.
