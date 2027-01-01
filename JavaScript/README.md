# PETOOH in JavaScript 🐓

Use the [flock's Node.js version](.node-version). Run these commands from the `JavaScript` directory in a POSIX shell. No packages are required.

## Run and test

```sh
node cli.js ../test.koko
printf A | node cli.js ../Haskell/test/echo.koko
node --test
```

The rooster signs his name with six bytes, `PETOOH`. The [echo chick](../Haskell/test/echo.koko) reads one byte from standard input and writes `A`. Neither bird adds a line feed. Each `kukarek` at the end of input stores zero.

The CLI checks the whole [program](../SPEC.md) before the chick gets any feed. Errors go to standard error with exit code 1. Bytes already written to standard output stay there.

## Use as an ES module

Import the interpreter in Node.js or a browser module.

```js
import Petooh from './petooh.js';

const chick = new Petooh();
chick.listen(null, 'kuka');
chick.listen(null, 'rek Kukarek');
const echo = chick.told(Uint8Array.of(0xff)); // Uint8Array [255]

chick.listen(null, 'Ko Kukarek kudah');
try {
    chick.told();
} catch (error) {
    console.log(error.output); // Uint8Array [1]
    console.error(error.message); // Cannot move left of the first cell
}
```

`listen(error, chunk)` joins text chunks into one program. A call can span chunks. A source error discards the chunks and rethrows the original error.

`told(input)` takes a `Uint8Array` of feed and returns a `Uint8Array` of output. Omit the input for an empty feed. Each run starts at cell 0 with 65,536 empty nests. It consumes the program even if it fails. A syntax error leaves `error.output` empty. A run-time error keeps the bytes the chick has already crowed in `error.output`.

## Follow one call at a time

The [Playground](https://petooh.perd.dev/) uses the named export `Machine`. With `new Machine(source, onCommand)`, the optional callback gets the start and end of each recognised call, including calls before a syntax error. Both offsets count UTF-16 code units from zero. The end is exclusive, so the two calls in `KoKo` cover `[0, 2)` and `[2, 4)`. A syntax error has an `offset` in the same source string.

While `machine.pc < machine.commands.length`, call `machine.step(readByte, writeByte)` to run one command. Return zero from `readByte()` at the end of the feed. Each `writeByte(byte)` receives one byte. After a step, `machine.pc` points to the next call and `machine.cells[machine.pointer]` holds the byte in the current nest.
