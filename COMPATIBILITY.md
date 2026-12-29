# PETOOH compatibility 🐓

Seventeen birds share the roost. None follows the whole [language standard](SPEC.md) yet. If your chick needs to read a byte, choose [Haskell](Haskell/README.md#input-and-output). If it only needs to crow, the [first seven lessons](examples/README.md) use plain ASCII and fit in eight cells.

## Who listens?

Only Haskell implements all eight calls. Pass the program as a file so `kukarek` can read standard input. The [echo chick](Haskell/test/echo.koko) repeats even the byte `FF`. At end of input, Haskell stops with `Expected an input byte.` The standard says to store zero and carry on.

The other sixteen have seven calls. F# and Ruby skip `kukarek`. The other fourteen reject it. None of these sixteen reads a byte, so they have no end-of-input rule for the call.

## Meet the flock

Try `K-o Kukarek`. The standard rejects the split call before the bird can make a sound. Some parsers join the pieces and write the value `01`. Others skip the pieces and write `00`.

Each name links to the source. For Java, LLVM and Windows x64, the tape and output columns describe the generated program. The standard allows one leading byte order mark (BOM). The rooster starts at cell 0 on a tape of 65,536 cells, stops on a step past either edge and writes one raw byte per `Kukarek`.

| Implementation | `K-o` | UTF-8 BOM | Tape and edge behaviour | Output |
| --- | --- | --- | --- | --- |
| [ABAP](ABAP/petooh.abap) | Reads `Ko` | Ignored | 65,535, checked | SAP text |
| [Clojure](Clojure/src/petooh.clj) | Error | Ignored | Grows right | Text |
| [C#](CSharp/Petooh.cs) | Reads `Ko` | Ignored | 32,768, checked | Text |
| [C# with debugger](CSharpWithDebug/Interpreter.cs) | [Reads `Ko`](CSharpWithDebug/Parser.cs) | Ignored | Grows right | Text |
| [F#](F%23/petooh.fs) | Skips | Ignored | 65,536, wraps at both ends | Text |
| [Go](Go/petooh/petooh.go) | Reads `Ko` | Ignored | Grows right | Byte |
| [Haskell](Haskell/petooh.hs) | Error | Rejected | 65,536, checked | Byte |
| [Java](Java/src/main/java/ru/serce/petooc/Petooc.java) | Reads `Ko` | Ignored | 32,767, checked on access | Text |
| [JavaScript](JavaScript/petooh.js) | Reads `Ko` | Ignored | Grows right | Text, CLI adds LF |
| [LLVM](LLVM-compiler/src/ir.cpp) | [Error](LLVM-compiler/src/input.cpp) | Rejected | 32,768 by default, checked | C `putchar` |
| [Perl](Perl/petooh.pl) | Reads `Ko` | Ignored | Grows right | Byte, CLI adds newline |
| [PHP](PHP/petooh.php) | Reads `Ko` | Ignored | Grows right | Byte |
| [Python](Python/petooh.py) | Reads `Ko` | Ignored | 65,535 by default, checked | Byte |
| [Ruby](Ruby/petooh.rb) | Skips | Ignored | Grows both ways | Byte |
| [Rust](Rust/src/main.rs) | Reads `Ko` | Ignored | Grows right | UTF-8 text |
| [Scala](Scala/src/main/scala/ru/zuynew/petooh/Petooh.scala) | Error | Rejected | Grows right | Byte |
| [Windows x64](win-compiler/petoohc.py) | Reads `Ko` | Ignored | 65,535, checked, starts at 32,767 | Byte |

### Which calls get through?

- **Reads `Ko`.** These birds keep only the letters `adehkKoOru` and check the calls that remain. The C# debugger also looks at the next original character after `Kud` or `kud`. It rejects `Kud-ah` where the other filters read `Kudah`.
- **Skips.** F# and Ruby look for whole commands and ignore everything else. Neither half of `K-o` counts as a call.
- **Error.** Clojure ignores characters outside the command alphabet but rejects stray letters from it. The lone `K` is enough to stop it. Haskell, LLVM and Scala reject unknown text too. All three allow extra separators. Haskell accepts a vertical tab, LLVM accepts vertical tabs and form feeds, and Scala uses `isWhitespace`.

An ignored BOM can slip past the parser even between calls. A rejected BOM fails even at the start. Save `.koko` files as UTF-8 without a BOM to keep the flock together. File readers also differ on invalid bytes. For example, Rust requires UTF-8, while Python and the Windows compiler discard non-ASCII bytes.

### Nests, loops and errors

All seventeen use zeroed cells and wrap values both ways, so `kO` on a fresh cell gives `255` and the next `Ko` gives `0`. All check loop pairs before execution, skip a zero loop and repeat on a non-zero current cell. Loops can nest. In `Ko Kud Kudah kud Kukarek` the rooster checks the *new* nest at `kud` and writes the value `00`. See the [Haskell loop and boundary tests](Haskell/test/Main.hs) and [Go tests](Go/petooh/petooh_test.go).

A checked tape stops on a move past either edge. A tape that grows right still fails on a step left from the first cell. Try `kudah` as your entire program. F# wraps to the last cell, Ruby adds a nest on the left and the Windows program takes one step from the middle. Java changes the pointer without touching the array, so it takes a later cell access to trigger an error. For LLVM, [`-b 65536`](LLVM-compiler/README.md) sets the standard size.

An unmatched `Kud` after `Kukarek` prevents all output. A bad move during a run is different. In `Kukarek kudah`, Go and the [C# debugger's normal runner](CSharpWithDebug/NormalRunner.cs) write `00` before they fail. The [JavaScript CLI](JavaScript/cli.js) and [plain C# interpreter](CSharp/Petooh.cs) print only after a successful run, so they lose that byte. The [LLVM tests](LLVM-compiler/tests/CMakeLists.txt) and [Windows tests](win-compiler/test_petoohc.py) distinguish compiler errors from failures in the generated program.

### How many bytes in a crow?

A byte writer sends the cell value straight to output. A text writer turns it into a character first. The final bytes then depend on the encoding. Try `kO Kukarek` on a fresh tape.

| Bird | Output in hex | Why |
| --- | --- | --- |
| Standard, Go and Haskell | `FF` | One byte |
| [Perl on Linux](Perl/t/cli.t) | `FF 0A` | One byte and a newline |
| [Rust](Rust/tests/cli.rs) | `C3 BF` | UTF-8 for `ÿ` |
| [JavaScript CLI](JavaScript/petooh.test.js) | `C3 BF 0A` | UTF-8 for `ÿ` and a line feed |

The [JavaScript module](JavaScript/README.md#use-as-an-es-module) returns the string `ÿ` without the extra line feed. ABAP displays characters in SAP GUI. LLVM passes the byte to the host's `putchar` and ignores its return value. Go checks for failed or short writes.

## What has been checked?

All seventeen birds ran the [seven examples without input](examples/README.md). Their output matched the lessons, with the extra newline from the JavaScript and Perl command-line tools. The compiler checks ran the generated JVM classes, LLVM bitcode and Windows executables. The [ABAP checks](ABAP/README.md#tests) used the interpreter class translated to JavaScript. They do not cover the SAP GUI file picker or display.

Haskell also ran [the echo example](examples/README.md#8-repeat-after-the-rooster). These small programs cover all eight calls between them. The parser, tape limits and error cases in the table also draw on the linked source and implementation tests.

The [pull request checks](.github/workflows/tests.yml) compare the seven JavaScript runs with their expected output, including the self-portrait in the [README](README.md). Haskell checks a binary echo and its current error on empty input. Passing these checks leaves the differences above in place.
