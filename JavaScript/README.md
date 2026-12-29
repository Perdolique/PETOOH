# PETOOH in JavaScript

Use the Node.js version in [.node-version](.node-version). Run the commands below from the `JavaScript` directory. No packages are required.

## Run and test

```sh
node cli.js ../test.koko
node --test
```

The example prints `PETOOH`. Errors go to stderr with exit code 1.

## Use as an ES module

Import the interpreter in Node.js or a browser module.

```js
import Petooh from './petooh.js';

const petooh = new Petooh({ cleanBrain: true });
petooh.listen(null, 'Ko'.repeat(65));
petooh.listen(null, 'Kukarek');
console.log(petooh.told()); // A
```

`listen(error, chunk)` accepts parts of a program or rethrows the input error.

Commands can span chunks. Call `told()` to run the buffered code.

By default, memory and output persist until you call `cleanBrain()`.

Set `cleanBrain: true` to reset after each `told()` call, even on errors.
