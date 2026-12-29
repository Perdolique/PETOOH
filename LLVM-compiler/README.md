# pthc – PETOOH to LLVM bitcode

## Build and test

Check [CMakeLists.txt](CMakeLists.txt) for the required CMake, LLVM and C++ versions. Use a matching Clang compiler and C++ standard library. Install the LLVM development files and tools, including `lli`.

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

The example prints `PETOOH`. Use `-b <bytes>` to change the default 32,768 cells.

The program exits with code 1 if the pointer moves outside that range.

To inspect the IR or build a native executable, run these commands.

```sh
llvm-dis build/example.bc -o build/example.ll
clang -O2 build/example.bc -o build/example
build/example
```
