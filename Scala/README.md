# PETOOH in Scala

Use the JDK from the [shared Java setup](../.github/workflows/tests.yml) and the sbt version in [project/build.properties](project/build.properties). The build downloads the Scala version set in [build.sbt](build.sbt).

From the `Scala` directory, build and test the JAR, then run the example.

```sh
sbt testFull
java -jar target/petooh.jar ../test.koko
```

The JAR includes the Scala runtime. The example prints `PETOOH` without a newline.

Use `testFull` to rerun the tests even when only `../test.koko` has changed.

Check formatting with `sbt scalafmtCheckAll scalafmtSbtCheck`.

The interpreter reports errors on stderr and exits with code 1.
