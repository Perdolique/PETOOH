# PETOOH in Clojure 🐓

Use the JDK and [Clojure CLI](https://clojure.org/guides/install_clojure) versions from the [Clojure job](../.github/workflows/tests.yml). The CLI reads the Clojure version from [deps.edn](deps.edn).

Run the commands below from the `Clojure` directory.

## Usage

Give the rooster a program file to leave standard input free for data. The first example prints `PETOOH`. The [echo chick](../tests/io/echo.koko) repeats the single byte `K`.

```sh
clojure -M clojure_petooh.clj ../test.koko
printf K | clojure -M clojure_petooh.clj ../tests/io/echo.koko
```

Without a file, the rooster reads the whole program from standard input. That leaves an empty feed for the chick.

```sh
clojure -M clojure_petooh.clj < ../test.koko
```

Each `kukarek` reads one byte or stores zero at the end of the feed. Each `Kukarek` writes one raw byte to standard output. The rooster adds no newline.

The interpreter checks the [whole program](../SPEC.md#source-files) before it reads any data or writes any bytes. It starts at cell 0 on a fresh tape of 65,536 bytes. A step off either end or a failed read or write stops the run. The rooster reports errors on standard error and exits with code 1. Bytes already written stay in the nest.

## Tests

The [shared tests](../tests/README.md) run each program file through the CLI and check its status and exact output bytes.

```sh
clojure -M:test
```
