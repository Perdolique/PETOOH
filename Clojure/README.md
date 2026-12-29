# PETOOH in Clojure

Use the JDK and [Clojure CLI](https://clojure.org/guides/install_clojure) versions from the [Clojure job](../.github/workflows/tests.yml). The CLI reads the Clojure version from [deps.edn](deps.edn).

Run both commands from the `Clojure` directory.

## Usage

The interpreter reads from standard input. This example prints `PETOOH`.

```sh
clojure -M clojure_petooh.clj < ../test.koko
```

## Tests

```sh
clojure -M:test
```
