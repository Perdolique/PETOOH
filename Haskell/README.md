# PETOOH in Haskell 🐓

Use the GHC and Cabal versions from the [Haskell job](../.github/workflows/tests.yml). GHC includes all the packages listed in [petooh.cabal](petooh.cabal).

Run these commands from the `Haskell` directory.

```sh
cabal run -v0 petooh -- ../test.koko
cabal test --offline --test-show-details=direct
```

The rooster prints `PETOOH` without a trailing newline. The tests run the [shared programs](../tests/README.md) through the CLI and check the status and exact output bytes.

You can also pass the whole program on standard input. This leaves an empty feed for the chick, so each `kukarek` stores zero.

```sh
runhaskell petooh.hs < ../test.koko
```

## Input and output

`Kukarek` writes the current byte to standard output. Lowercase `kukarek` reads one byte from standard input. At the end of the feed, every read stores zero and the chick carries on.

Pass the program as a file to leave standard input free for data. The [echo chick](test/echo.koko) repeats `A`.

```sh
printf A | cabal run -v0 petooh -- test/echo.koko
```

The rooster checks the [whole program](../SPEC.md#source-files) before it reads any data or writes any bytes. Each run starts at cell 0 on a fresh tape of 65,536 bytes. Moving past either end or failing to read or write stops the run. The interpreter reports errors on standard error and exits with code 1. Bytes already written stay in the nest.

## History

The original [2012 interpreter] was recovered from the [archives].

[2012 interpreter]: http://lpaste.net/69747
[archives]: http://static.bitcheese.net/psto/ky6uk.psto.net/ononfz.html
