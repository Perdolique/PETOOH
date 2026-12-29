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

Use the [Node.js version pinned for the flock](JavaScript/.node-version). Run this from the repository root. No packages to install.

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

Mind the capital `K`. `Kukarek` crows and `kukarek` listens. See [which birds can listen](COMPATIBILITY.md#who-listens) before trying the echo lesson.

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

Each name links to the setup guide. The tool links take you to the files that set the versions. Check the [compatibility table](COMPATIBILITY.md) before relying on a particular tape size, input call or output byte.

| Guide | Kind | Tools |
| --- | --- | --- |
| [ABAP](ABAP/README.md) | Interpreter | SAP S/4HANA, Standard ABAP, SAP GUI |
| [Clojure](Clojure/README.md) | Interpreter | JDK, Clojure CLI |
| [C#](CSharp/README.md) | Interpreter | [.NET SDK](CSharp/global.json) |
| [C# with debugger](CSharpWithDebug/README.md) | Interpreter and debugger | [.NET SDK](CSharpWithDebug/global.json) |
| [F#](F%23/README.md) | Interpreter | [.NET SDK](F%23/global.json) |
| [Go](Go/README.md) | Interpreter | [Go](Go/go.mod) |
| [Haskell](Haskell/README.md) | Interpreter with input | [GHC](Haskell/petooh.cabal), Cabal |
| [Java](Java/README.md) | JVM bytecode compiler | [JDK](Java/build.gradle) |
| [JavaScript](JavaScript/README.md) | Interpreter | [Node.js](JavaScript/.node-version) |
| [LLVM](LLVM-compiler/README.md) | LLVM bitcode compiler | [CMake, LLVM](LLVM-compiler/CMakeLists.txt), Clang, C++ standard library |
| [Perl](Perl/README.md) | Interpreter | [Perl](Perl/petooh.pl) |
| [PHP](PHP/README.md) | Interpreter | [PHP CLI](PHP/.php-version) |
| [Python](Python/README.md) | Interpreter | [Python](Python/.python-version) |
| [Ruby](Ruby/README.md) | Interpreter | [Ruby](Ruby/.ruby-version) |
| [Rust](Rust/README.md) | Interpreter | [Rust](Rust/Cargo.toml), Cargo |
| [Scala](Scala/README.md) | Interpreter | JDK, [sbt](Scala/project/build.properties), [Scala](Scala/build.sbt) |
| [Windows x64](win-compiler/readme.md) | Native compiler | Windows x64, [Python](win-compiler/.python-version), FASM |

The [online demo](https://ky6uk.github.io/PETOOH/) runs an older interpreter. It misses the `A` in [this example with a loop at the end of the file](Rust/tests/loop.koko).

## Keep the flock in step

When you change a tool version, update the bird's own guide. Run `python3 .github/check_docs.py` from the repository root with Python 3.11 or later. The [pull request checks](.github/workflows/tests.yml) run the same command. It checks versions, local links, the list of birds, command names and examples. If a call changes its behaviour, update the [compatibility notes](COMPATIBILITY.md) too.

## How the flock grew

PETOOH [hatched on 6 June 2012](https://github.com/Perdolique/PETOOH/commit/255f484) with a Perl interpreter, a short README and `test.koko`. The [Haskell interpreter joined the flock in 2014](https://github.com/Perdolique/PETOOH/commit/0512592) and brought the lowercase input call with it.

[MIT licence](LICENSE) © 2012 Pier Dolique.
