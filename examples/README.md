# Eight lessons in the henhouse 🐣

Run these commands from the repository root. The first seven programs take no input and work on [all seventeen implementations](../COMPATIBILITY.md). We use [Node.js](../JavaScript/README.md) here. The last chick listens, so it needs [Haskell](../Haskell/README.md#input-and-output). See the [eight commands](../SPEC.md#instructions) if you lose count of the `Ko` calls.

The results below are what the programs write. The Node.js CLI adds one more line feed after each run. Count it if you are weighing the eggs by the byte.

## 1. The rooster signs his name

[The original example](../test.koko) prints `PETOOH`. The first loop adds eight to the next cell ten times. That makes 80, the ASCII code for `P`. Watch how the rooster gets both `O`s for the price of one calculation.

```sh
node JavaScript/cli.js test.koko
```

## 2. First crow of the day

[Hello, World!](hello-world.koko) prints `Hello, World!`. One loop fills four cells with 70, 100, 40 and 90. The bird picks a nearby value for each letter and nudges it up or down. It keeps the space handy for the final `!`.

```sh
node JavaScript/cli.js examples/hello-world.koko
```

## 3. Count the eggs

[The egg counter](numbers.koko) prints `0123456789`. Six rounds of eight give 48, the ASCII code for the digit `0`. Each `Ko Kukarek` after that lays the next digit.

```sh
node JavaScript/cli.js examples/numbers.koko
```

## 4. Teach the chicks their ABCs

[The alphabet](alphabet.koko) prints `ABCDEFGHIJKLMNOPQRSTUVWXYZ`. Thirteen trips across the tape put 65 (`A`) in one cell and 26 in the next. Each round prints one letter, advances to the next and ticks one chick off the register.

```sh
node JavaScript/cli.js examples/alphabet.koko
```

## 5. Three hens, two eggs each 🥚

[The multiplication lesson](multiplication.koko) prints `6`. The hens have done their bit. Now the rooster has to count the eggs and print the bill.

```sh
node JavaScript/cli.js examples/multiplication.koko
```

### Count first

`KoKoKo` puts three hens in cell 0. Cell 1 is the empty basket. The first loop makes one trip per hen.

```text
Kud
    Kudah KoKo
    kudah kO
kud
```

`Kudah KoKo` steps right and puts two eggs in the basket. Then `kudah kO` steps left and takes one hen off the list. The closing `kud` checks the cell under the pointer, so the trip back matters.

| Point in the first loop | Cell 0 · hens left | Cell 1 · eggs | Pointer |
| --- | ---: | ---: | --- |
| Before the loop | 3 | 0 | Cell 0 |
| After hen 1 | 2 | 2 | Cell 0 |
| After hen 2 | 1 | 4 | Cell 0 |
| After hen 3 | 0 | 6 | Cell 0 |

No hens left, so the loop ends. The basket holds the number 6. A `Kukarek` over that basket would write `0x06`, an ASCII control character.

### Print the answer

The ASCII digits start at 48 for `0`. To print a single digit, add 48 to the count. The rooster reuses the empty hen counter for the job. Six `Ko` calls set it to 6. The second loop adds eight to the basket on each of six trips. Now cell 1 holds `6 + 48 = 54`, the ASCII code for `6` (`0x36`). The last `Kudah Kukarek` steps over and prints it.

Try adding one `Ko` to the first line. A fourth hen brings the total to `8`. A fifth hen catches the rooster out. Ten eggs need two digits, but the program writes a single byte with value 58. That prints `:`.

## 6. Build a row of nests, then another

[The nesting loops](nested-loops.koko) use an outer counter for two rows and an inner counter for three nests per row. The inner loop visits three cells holding `(`, `o` and `)`. The outer loop writes a line feed after each row, including the last.

```sh
node JavaScript/cli.js examples/nested-loops.koko
```

```text
(o)(o)(o)
(o)(o)(o)
```

## 7. Sit for a portrait

[The self-portrait](rooster.koko) draws the [rooster at the top of the README](../README.md). The first loop prepares seven cells. One holds the line feed, another becomes a space and the rest sit near the codes for the feathers, beak and feet. Each block after the setup draws one row. The last row ends at the toes.

```sh
node JavaScript/cli.js examples/rooster.koko
```

## 8. Repeat after the rooster

[The echo chick](../Haskell/test/echo.koko) reads one byte with `kukarek` and repeats it with `Kukarek`. Feed it `A` and it writes `A`. Run this in a POSIX shell with GHC and Cabal installed.

```sh
(cd Haskell && printf A | cabal run -v0 petooh -- test/echo.koko)
```

Pass the program as a file so the chick can listen on standard input. Only Haskell supports this call today. With an empty feed it [reports an error](../COMPATIBILITY.md) where the [standard](../SPEC.md#input-and-output) says to store zero.
