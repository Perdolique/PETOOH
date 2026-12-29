# petooc – PETOOH to Java bytecode compiler

Use the JDK specified in [build.gradle](build.gradle) to build the compiler and run the generated classes.

Run these commands from `Java`. On Windows, use `gradlew.bat`.

## Build and test

```sh
./gradlew build
```

To build only the compiler, run `./gradlew jar`.

## Compile and run

```sh
java -jar build/libs/petooc.jar ../test.koko
java test
```

The compiler writes `test.class` to the current directory.

The class runs without the compiler JAR and prints `PETOOH`.
