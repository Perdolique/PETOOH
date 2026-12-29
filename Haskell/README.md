# PETOOH in Haskell

Use [GHC 9.14.2] and [Cabal 3.18.2.0]. GHC includes all required packages.

Run these commands from the `Haskell` directory.

```sh
cabal run -v0 petooh -- ../test.koko
cabal test
```

The example prints `PETOOH` without a trailing newline.

You can also pass the program on standard input.

```sh
runhaskell petooh.hs < ../test.koko
```

## Input and output

`Kukarek` writes the current byte. Lowercase `kukarek` reads one byte from stdin.

Pass the program as a file to leave stdin free for data.

```sh
printf A | cabal run -v0 petooh -- test/echo.koko
```

The tape has 65,536 cells. Moving past either end is an error.

The interpreter reports errors on stderr and exits with code 1.

## History

The original [2012 interpreter] was recovered from the [archives].

[GHC 9.14.2]: https://downloads.haskell.org/ghc/9.14.2/
[Cabal 3.18.2.0]: https://downloads.haskell.org/cabal/cabal-install-3.18.2.0/
[2012 interpreter]: http://lpaste.net/69747
[archives]: http://static.bitcheese.net/psto/ky6uk.psto.net/ononfz.html
