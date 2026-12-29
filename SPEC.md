# PETOOH language specification 🐓

A chick can tell `Ko` from `kO` before it can fly. A PETOOH implementation must do the same. This document defines the language. See [the flock's compatibility notes](COMPATIBILITY.md) for what each implementation does today.

## Source files

The usual file extension is `.koko`. Source must be valid UTF-8. A single byte order mark (BOM, `EF BB BF` in hex) is allowed only at the very start, before any spaces or other separators. The rooster skips this mark.

Commands are case-sensitive. They can touch or have any number of separators between them. The only separators are a space, a horizontal tab, a carriage return, a line feed and a hyphen (`-`). They can also appear before the first command and after the last. A separator cannot split a command.

| Source | What the chick sees |
| --- | --- |
| `KoKo` or `Ko-Ko` | Two increments |
| `Kudahkudah` | One step right, one step left |
| `K-o` | Syntax error |
| `Ko # one egg` | Syntax error. PETOOH has no comments. |

## Grammar

In this EBNF, quotes mark literal text, a comma joins parts and `|` means a choice. Parentheses group parts, brackets mean optional and braces mean zero or more repeats. `BOM` is the mark above. `HT`, `CR` and `LF` stand for bytes `09`, `0D` and `0A` in hex.

```ebnf
program = [ BOM ], gap, body ;
body    = { ( action | loop ), gap } ;
action  = "Ko" | "kO" | "Kudah" | "kudah" | "Kukarek" | "kukarek" ;
loop    = "Kud", gap, body, "kud" ;
gap     = { " " | HT | CR | LF | "-" } ;
```

Read left to right. At each position take the longest matching command. In particular, recognise `Kudah` before `Kud` and `kudah` before `kud`. Check the entire source before running it, even the parts the rooster will skip.

## Execution model

The coop has a fixed tape of 65,536 cells (64 KiB), numbered `0` to `65,535`. Each holds one unsigned byte, initially zero. The data pointer starts at cell `0`. The current cell is the one under the pointer.

Start at the first command. After each command, go to the next one unless a loop changes the order. Reaching the end of the program is a successful stop. An empty file or a file of separators alone does nothing.

## Instructions

Every bird must know all eight calls. Only `Kudah` and `kudah` move the data pointer.

| Command | Effect |
| --- | --- |
| `Ko` | Add one to the current byte. `255` becomes `0`. |
| `kO` | Subtract one from the current byte. `0` becomes `255`. |
| `Kudah` | Move one cell to the right. |
| `kudah` | Move one cell to the left. |
| `Kukarek` | Write the current byte to output. Leave the cell unchanged. |
| `kukarek` | Read one input byte into the current cell. At end of input, store `0`. |
| `Kud` | If the current byte is zero, jump to the command after the matching `kud`. |
| `kud` | If the current byte is non-zero, jump to the command after the matching `Kud`. |

## Loops

Each `kud` closes the nearest open `Kud`. Loops can nest. The rooster checks the cell under its feet at each end of the loop, even if it has wandered off to another nest.

```text
Ko Kud Kudah kud Kukarek
```

Cell 0 holds one egg. The loop starts, steps right and tests cell 1. That nest is empty, so the loop ends. `Kukarek` writes one zero byte. The egg in cell 0 is still there.

An empty loop (`Kudkud`) skips ahead on zero and repeats forever on any other value. A closing `kud` can be the last command in the file.

## Input and output

The program and its input data are separate. `kukarek` takes the next byte in order. At end of input it stores zero on every read and execution continues. The chick cannot tell a real zero byte from the end of its feed by looking at the cell.

`Kukarek` writes exactly one byte. There is no character conversion, line ending conversion or extra newline at the end of a run. For example, `kO Kukarek` writes the single byte `FF`, even if the terminal cannot display it.

## Errors

- **Syntax error.** Reject invalid UTF-8, a misplaced or repeated BOM, unknown text, incomplete commands and any unmatched `Kud` or `kud`. Reject the whole program before it reads any input data or writes any output. Even in `Kukarek Kud` the rooster must stay silent.
- **Run-time error.** Stop immediately if a step would leave the tape, even if no later command would use the new cell. Moving left from cell `0` or right from cell `65,535` is an error. The tape does not wrap or grow.
- **Input or output failure.** Stop with a run-time error if a read or write fails. A clean end of input is a normal read of zero.

Report failure separately from the program's output. Bytes already written before a run-time error remain part of that output. In `Kukarek kudah` the rooster writes one zero byte before stepping off the tape.

## Conformance

A conforming interpreter or compiler must accept the grammar above and follow all eight instructions, including the rules for errors. For a compiler, count the behaviour of the generated program too. The flock can choose its own tools, storage and wording for diagnostics.

Use these checks for a first peck at a new implementation. All byte values in the last two columns are hexadecimal. Each row starts with a fresh tape.

| Program | Input | Expected result |
| --- | --- | --- |
| `kukarek Kukarek` | `4B` (the K in `Ko`) | `4B` |
| `Ko kukarek Kukarek` | Empty | `00` |
| `kO Kukarek Ko Kukarek` | Empty | `FF 00` |
| `Kud Kud Kukarek kud kud` | Empty | No output |
| `K-o Kukarek` | Empty | Syntax error, no output |
| `Kukarek Kud` | Empty | Syntax error, no output |
| `kudah` | Empty | Run-time error, no output |
| `Kukarek kudah` | Empty | `00`, then a run-time error |
