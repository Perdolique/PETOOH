# PETOOH in Scala 🐓

Use the JDK from the [shared Java setup](../.github/workflows/tests.yml) and the sbt version in [project/build.properties](project/build.properties). The build downloads the Scala version set in [build.sbt](build.sbt).

From the `Scala` directory, build and test the JAR, then run the examples.

```sh
sbt testFull
java -jar target/petooh.jar ../test.koko
printf K | java -jar target/petooh.jar ../tests/io/echo.koko
```

The JAR includes the Scala runtime. The rooster prints `PETOOH` without a newline. The [echo chick](../tests/io/echo.koko) repeats the single byte `K`.

Each `kukarek` reads one byte from standard input or stores zero at the end of the feed. Each `Kukarek` writes one raw byte to standard output.

The interpreter checks the [whole program](../SPEC.md#source-files) before it reads any data or writes any bytes. Each run starts at cell 0 on a fresh tape of 65,536 bytes. A step off either end or a failed read or write stops the run. The rooster reports errors on standard error and exits with code 1. Bytes already written stay in the nest.

Use `testFull` to rerun the tests even when only `../test.koko` or the [shared programs](../tests/README.md) have changed. The tests run each shared program through the JAR and check its status and exact output bytes.

Check formatting with `sbt scalafmtCheckAll scalafmtSbtCheck`.
