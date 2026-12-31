# PETOOH compatibility 🐓

## Meet the flock

All [17 birds](README.md#pick-a-bird) follow the same [language rules](SPEC.md). A chick gets 65,536 empty nests and starts at nest 0. Each nest holds one byte. The byte wraps in both directions. The pointer stops with an error at the first step past either end.

Save the program as UTF-8. One byte order mark is welcome at the very start. Keep each call whole. `Ko-Ko` adds two, while `K-o` is a syntax error. Remove comments and stray punctuation from older programs. The rooster checks even the branches it will skip.

## Who listens?

Every bird knows `kukarek`. Pass the program as a file and feed its input bytes on standard input. For [Java](Java/README.md), [LLVM](LLVM-compiler/README.md) and [Windows x64](win-compiler/readme.md), feed the program you built. At the end of the feed, every read puts zero in the current nest and the chick carries on.

| Where the chick runs | How to feed it |
| --- | --- |
| [Clojure](Clojure/README.md), [Haskell](Haskell/README.md) and [PHP](PHP/README.md) | These birds can also read the program itself from standard input. In that case the feed is empty. |
| [C# debugger](CSharpWithDebug/README.md) | In step mode, use `-d --input chicks.bin`. The keyboard advances the debugger. |
| [ABAP](ABAP/README.md) | Choose a separate input file in SAP GUI. Choose an output path before the run to save the exact bytes as well as seeing a preview. |

Leaving out the input file in the debugger or SAP GUI gives the chick an empty feed. A failed read is an error.

## How many bytes in a crow?

Each `Kukarek` writes one byte. Capture the output in a file if the terminal makes a mess of the feathers. JavaScript and Perl no longer add a line feed. To print one, put `0A` in a cell and call `Kukarek`.

| Program | Output in hex | Result |
| --- | --- | --- |
| `kO Kukarek` | `FF` | Success |
| `Kukarek Kud` | None | Syntax error before execution |
| `Kukarek kudah` | `00` | Run-time error after the first byte |

## Moving older code to the standard

- [JavaScript](JavaScript/README.md) still accepts pieces of a program through `listen`. Pass input bytes to `told(input)` and use the returned `Uint8Array`. Each call starts fresh. Drop the `cleanBrain` option.
- [Go](Go/README.md) now takes two readers and one writer. Change `Process(source, output)` to `Process(source, input, output)`. Use an empty reader for an empty feed.
- [Python](Python/README.md) uses `Interpreter()` without `maxmem`. Each call to `evaluate` starts with a fresh tape, even after an error.
- [LLVM](LLVM-compiler/README.md) uses the standard tape size. Drop `-b` and its value from build commands.

## What has been checked?

Each project runs the [shared programs](tests/README.md) through its usual tests. Compilers run the programs they build. The tests compare the status and the exact bytes, including any output before a run-time error.

[ABAP](ABAP/README.md#tests) runs the same cases on the interpreter class translated to JavaScript. These checks cover the bytes passed to and from the class. Running the report, selecting files and saving them through SAP GUI still need a real SAP system.

The [pull request checks](.github/workflows/tests.yml) select the affected birds. Changing the shared cases or the workflow calls in the whole flock. A bird needs a full score and a successful test job to pass.
