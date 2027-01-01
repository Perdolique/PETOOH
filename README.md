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

PETOOH is a tiny programming language with eight chicken calls. If you know Brainfuck, you already speak chicken.

**[Open the Playground](https://petooh.perd.dev/)** to watch [`rooster.koko`](examples/rooster.koko) draw this self-portrait in 234 crows.

## Your first crow

Run this from the repository root with [Node.js](JavaScript/.node-version). It prints `PETOOH` without a trailing newline.

```sh
node JavaScript/cli.js test.koko
```

## Eight calls

The rooster starts at cell `0` on a tape of 65,536 zeroed bytes. Values wrap between `0` and `255`. Stepping off either end is an error.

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

Case matters. [`kukarek Kukarek`](examples/README.md#8-repeat-after-the-rooster) reads one byte and echoes it back.

Calls can touch. Spaces, tabs, line breaks and hyphens can separate them. `Ko-Ko` adds two, but `K-o` breaks the [grammar](SPEC.md#grammar).

## How to spell PETOOH

The first loop in [`test.koko`](test.koko) adds eight ten times to make `80`, the ASCII code for `P`. For `OO`, the rooster crows twice.

```text
KoKoKoKoKoKoKoKoKoKo Kud-Kudah KoKoKoKoKoKoKoKo kudah kO kud-Kudah Kukarek
kudah KoKoKo Kud-Kudah kOkOkOkO kudah kO kud-Kudah Ko Kukarek
kudah KoKoKoKo Kud-Kudah KoKoKoKo kudah kO kud-Kudah kO Kukarek
kOkOkOkOkO Kukarek Kukarek
kOkOkOkOkOkOkO Kukarek
```

## Pick a bird

| Guide | Kind | Tools |
| --- | --- | --- |
| [ABAP](ABAP/README.md) | Interpreter | SAP S/4HANA, Standard ABAP, SAP GUI |
| [Clojure](Clojure/README.md) | Interpreter | JDK, Clojure CLI |
| [C#](CSharp/README.md) | Interpreter | [.NET SDK](CSharp/global.json) |
| [C# with debugger](CSharpWithDebug/README.md) | Interpreter and debugger | [.NET SDK](CSharpWithDebug/global.json) |
| [F#](F%23/README.md) | Interpreter | [.NET SDK](F%23/global.json) |
| [Go](Go/README.md) | Interpreter | [Go](Go/go.mod) |
| [Haskell](Haskell/README.md) | Interpreter | [GHC](Haskell/petooh.cabal), Cabal |
| [Java](Java/README.md) | JVM bytecode compiler | [JDK](Java/build.gradle) |
| [JavaScript](JavaScript/README.md) | Interpreter | [Node.js](JavaScript/.node-version) |
| [LLVM](LLVM-compiler/README.md) | LLVM bitcode compiler | [CMake, LLVM](LLVM-compiler/CMakeLists.txt), Clang, C++ standard library, [Python 3.9 or later](LLVM-compiler/tests/CMakeLists.txt) for tests |
| [Perl](Perl/README.md) | Interpreter | [Perl](Perl/petooh.pl) |
| [PHP](PHP/README.md) | Interpreter | [PHP CLI](PHP/.php-version) |
| [Python](Python/README.md) | Interpreter | [Python](Python/.python-version) |
| [Ruby](Ruby/README.md) | Interpreter | [Ruby](Ruby/.ruby-version) |
| [Rust](Rust/README.md) | Interpreter | [Rust](Rust/Cargo.toml), Cargo |
| [Scala](Scala/README.md) | Interpreter | JDK, [sbt](Scala/project/build.properties), [Scala](Scala/build.sbt) |
| [Windows x64](win-compiler/readme.md) | Native compiler | Windows x64, [Python](win-compiler/.python-version), FASM |

[Examples](examples/README.md) · [Language standard](SPEC.md) · [Compatibility](COMPATIBILITY.md) · [Add an implementation](tests/README.md#add-a-bird)

## How the flock grew

PETOOH [hatched on 6 June 2012](https://github.com/Perdolique/PETOOH/commit/255f484) with a Perl interpreter and `test.koko`. The [Haskell interpreter](https://github.com/Perdolique/PETOOH/commit/0512592) brought `kukarek` to the flock in 2014.

[MIT licence](LICENSE)
