# pthc – PETOOH to LLVM bitcode 🐓

## Build and test

Check [CMakeLists.txt](CMakeLists.txt) for the required CMake, LLVM and C++ versions. Use a matching Clang compiler and C++ standard library. Install the LLVM development files and tools, including `lli`. The tests use Python 3.9 or later and run the [shared programs](../tests/README.md) through both `lli` and native executables built with Clang.

Run these commands from `LLVM-compiler` with the LLVM tools on your path.

```sh
cmake -S . -B build -DCMAKE_CXX_COMPILER=clang++ -DCMAKE_BUILD_TYPE=Release \
    -DLLVM_DIR="$(llvm-config --cmakedir)"
cmake --build build --parallel
ctest --test-dir build --output-on-failure
```

## Compile and run

```sh
build/pthc ../test.koko -o build/example.bc
lli build/example.bc
```

The rooster checks the whole [UTF-8 program](../SPEC.md) before writing bitcode. The example crows `PETOOH` without a newline. Each run starts at cell 0 on a fresh tape of 65,536 zero bytes. The compiler can [check a whole run of steps in one go](docs/performance.md) if the chick keeps walking in the same direction.

`kukarek` takes one byte from standard input and stores zero at the end of the feed. `Kukarek` writes one byte to standard output. On Windows the chick uses binary mode. A step off the tape or a failed read or write stops the run with an error. Bytes already written stay in the output.

To inspect the IR or build a native executable, run these commands.

```sh
llvm-dis build/example.bc -o build/example.ll
clang -O2 build/example.bc -o build/example
build/example
```
