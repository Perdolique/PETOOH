# PETOOH in Python 🐓

Use the [flock's Python version](.python-version). Run these commands from the `Python` directory in a POSIX shell. No external packages are required.

```sh
python petooh.py ../test.koko
printf A | python petooh.py ../Haskell/test/echo.koko
python -W error -m unittest
```

The rooster writes `PETOOH` without a trailing newline. The [echo chick](../Haskell/test/echo.koko) reads one byte from standard input and writes `A`. Each `kukarek` at the end of input stores zero. Each `Kukarek` writes one raw byte to standard output.

The CLI checks the whole [program](../SPEC.md) before the chick can read or write. Errors go to standard error with exit code 1. Bytes already written stay in the output.

## Run a second brood

Create an interpreter with `Interpreter()`. Each call to `evaluate(code)` starts at cell 0 with 65,536 empty nests, even after an error. Both calls below write a single byte with value `01` in hex.

```python
from petooh import Interpreter

chick = Interpreter()
chick.evaluate("Ko Kukarek")
chick.evaluate("Ko Kukarek")
```
