# PETOOH in Rust 🐓

Use Rust 1.101 or later with Cargo. [Cargo.toml](Cargo.toml) sets the minimum Rust version for this bird.

Run these commands from the `Rust` directory.

```sh
cargo build --release --locked
./target/release/koko ../test.koko
cargo test --locked
```

The rooster prints `PETOOH`. To run another program with the same build, pass its path to `target/release/koko`.
