# PETOOH in Clojure

Use JDK 27 and the [Clojure CLI](https://clojure.org/guides/install_clojure).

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
