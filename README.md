# 🐓 PETOOH – a fundamentally new programming language

```text
  _  _  _
 ( \/ \/ )       .-~~-.
  \_   _/     .-' .--. '.
 ( o   )    .'   /    ) )
<___   |  .'   .'  .-' /
  ( )   \/   .'_.-'_.-'
   V   .----.____.-'
   (  (  \  \   /
    \  '-----' /
     '-.____.-'
        |   |
      _/| _/|
```

*Self-portrait by [`rooster.koko`](examples/rooster.koko). Eight cells, 234 crows and a steady beak.*

PETOOH is a tiny programming language with eight chicken calls, a row of byte-sized nests and one very busy rooster. If you know Brainfuck, you already speak most of it.

## Your first crow

With [Node.js 26.15.1](JavaScript/README.md), run this from the repository root. No packages to install.

```sh
node JavaScript/cli.js test.koko
```

The rooster announces himself.

```text
PETOOH
```

The program writes six letters. The JavaScript command-line tool adds a line feed. Try the [eight henhouse lessons](examples/README.md) to count eggs, teach the chicks their ABCs or draw the rooster above.

## Eight calls

The [language standard](SPEC.md) gives the rooster a tape of 65,536 cells, all set to zero. His feet mark the current cell. He starts at cell `0`. Byte values wrap between `0` and `255`. Stepping off either end of the tape is an error.

| PETOOH | Brainfuck | What the rooster does |
| --- | --- | --- |
| `Ko` | `+` | Add one to the current byte. |
| `kO` | `-` | Subtract one from the current byte. |
| `Kudah` | `>` | Step one cell right. |
| `kudah` | `<` | Step one cell left. |
| `Kukarek` | `.` | Write the current byte. |
| `kukarek` | `,` | Read one byte into the current cell. Store zero at end of input. |
| `Kud` | `[` | If the current byte is zero, skip past the matching `kud`. |
| `kud` | `]` | If the current byte is non-zero, jump back to the start of the loop body. |

Mind the capital `K`. `Kukarek` crows and `kukarek` listens. Only [Haskell](Haskell/README.md#input-and-output) listens today, and it reports an error if it runs out of input.

## How to spell PETOOH

Here is [`test.koko`](test.koko) in full. Ten `Ko` calls set up the first loop. Each trip adds eight to the next cell. Ten trips give `80`, the ASCII code for `P`. For the two `O`s, the rooster simply crows twice.

```text
KoKoKoKoKoKoKoKoKoKo Kud-Kudah KoKoKoKoKoKoKoKo kudah kO kud-Kudah Kukarek
kudah KoKoKo Kud-Kudah kOkOkOkO kudah kO kud-Kudah Ko Kukarek
kudah KoKoKoKo Kud-Kudah KoKoKoKo kudah kO kud-Kudah kO Kukarek
kOkOkOkOkO Kukarek Kukarek
kOkOkOkOkOkOkO Kukarek
```

Calls are case-sensitive. You can run them together or put spaces, tabs, line breaks or hyphens between them. Keep each call whole. `Ko-Ko` adds two, while `K-o` breaks the [grammar](SPEC.md#grammar).

## Pick a bird

Each name links to its guide. Check the [compatibility table](COMPATIBILITY.md) before relying on a particular tape size, input call or output byte.

| Guide | Kind | Tools |
| --- | --- | --- |
| [ABAP](ABAP/README.md) | Interpreter | SAP S/4HANA 2025 FPS02, Standard ABAP, SAP GUI |
| [Clojure](Clojure/README.md) | Interpreter | JDK 27, Clojure CLI |
| [C#](CSharp/README.md) | Interpreter | .NET 11 SDK |
| [C# with debugger](CSharpWithDebug/README.md) | Interpreter and debugger | .NET 11 SDK |
| [F#](F%23/README.md) | Interpreter | .NET 11 SDK |
| [Go](Go/README.md) | Interpreter | Go 1.27.5 |
| [Haskell](Haskell/README.md) | Interpreter with input | GHC 9.14.2, Cabal 3.18.2.0 |
| [Java](Java/README.md) | JVM bytecode compiler | JDK 27 |
| [JavaScript](JavaScript/README.md) | Interpreter | Node.js 26.15.1 |
| [LLVM](LLVM-compiler/README.md) | LLVM bitcode compiler | CMake 4.5.2, Clang and LLVM 23.1.8, C++23 standard library |
| [Perl](Perl/README.md) | Interpreter | Perl 5.44 |
| [PHP](PHP/README.md) | Interpreter | PHP 8.6.1 CLI |
| [Python](Python/README.md) | Interpreter | Python 3.15.3 |
| [Ruby](Ruby/README.md) | Interpreter | Ruby 4.1.0 |
| [Rust](Rust/README.md) | Interpreter | Rust 1.101 or later, Cargo |
| [Scala](Scala/README.md) | Interpreter | JDK 27, sbt 2.1.4, Scala 3.10.1 |
| [Windows x64](win-compiler/readme.md) | Native compiler | Windows x64, Python 3.15.3, FASM 1.73.35 |

The [online demo](https://ky6uk.github.io/PETOOH/) runs an older interpreter. It misses the `A` in [this example with a loop at the end of the file](Rust/tests/loop.koko).

## How the flock grew

PETOOH [hatched on 6 June 2012](https://github.com/Perdolique/PETOOH/commit/255f484) with a Perl interpreter, a short README and `test.koko`. The [Haskell interpreter joined the flock in 2014](https://github.com/Perdolique/PETOOH/commit/0512592) and brought the lowercase input call with it.

[MIT licence](LICENSE) © 2012 Pier Dolique.
