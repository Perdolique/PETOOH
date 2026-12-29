# PETOOH in Scala

Use JDK 27 and sbt 2.1.4. The build downloads Scala 3.10.1.

From the `Scala` directory, build and test the JAR, then run the example.

```sh
sbt testFull
java -jar target/petooh.jar ../test.koko
```

The JAR includes the Scala runtime. The example prints `PETOOH` without a newline.

Use `testFull` to rerun the tests even when only `../test.koko` has changed.

Check formatting with `sbt scalafmtCheckAll scalafmtSbtCheck`.

The interpreter reports errors on stderr and exits with code 1.
