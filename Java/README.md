# petooc – PETOOH to Java bytecode compiler 🐓

Use the JDK specified in [build.gradle](build.gradle) to build the compiler and run the classes it hatches.

Run these commands from `Java`. On Windows, use `gradlew.bat`.

## Build and test

```sh
./gradlew build
```

The tests compile the [shared programs](../tests/cases.txt) and run each valid class without the compiler JAR. To build just the compiler, run `./gradlew jar`.

## Compile and run

```sh
java -jar build/libs/petooc.jar ../test.koko
java test
```

The compiler checks the whole [source](../SPEC.md#source-files) and writes `test.class` to the current directory. The class runs on its own and crows `PETOOH` without a line feed.

## Feed the chick

The [echo chick](../Haskell/test/echo.koko) reads one byte from standard input with `kukarek` and writes it to standard output with `Kukarek`. Try it in a POSIX shell.

```sh
java -jar build/libs/petooc.jar ../Haskell/test/echo.koko
printf K | java echo
```

The chick writes `K`. At the end of its feed, each read gives zero. Every run starts at cell 0 with 65,536 empty nests. A step off the tape or a failed read or write stops the run. The rooster reports errors on standard error and keeps any bytes it has already written.
