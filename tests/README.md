# One test nest for the flock 🐣

Run the usual tests in any [implementation](../COMPATIBILITY.md#meet-the-flock). Each bird runs the same [programs](cases.txt) on a fresh tape. The expected results come from the [language standard](../SPEC.md), including its [eight starter checks](../SPEC.md#conformance). Keep tests that need a broken pipe or a failing reader in the projects that can set them up.

## Add a check

Put a small program in a group such as `errors/` and add a line to [cases.txt](cases.txt). Use one space between fields.

```text
io/echo io/k.in ok 4B
syntax/unclosed - syntax -
errors/left-after-output - runtime 00
```

1. The name is the path from this directory without `.koko`. Use a unique name. Separate the parts of each path with a single slash. Use letters, digits, underscores and hyphens within each part.
2. Give the path to the input bytes in a `.in` file, or `-` for empty input. The program itself is a separate file.
3. Use `ok` for success, `syntax` for rejection before execution or `runtime` for failure during execution. For a compiler, run the program it builds. A broken build or a timeout fails the test.
4. Write the entire output as pairs of upper-case hex digits. Use `-` for silence. In the last example the rooster writes one zero byte before stepping off the tape. Keep diagnostics separate from output.

Git preserves the bytes of the programs and input files. Take care when editing them. Some contain a byte order mark, unusual line breaks or invalid UTF-8. [The empty program](source/empty.koko) has no bytes at all.

## How far does the chick walk?

[The last nest](tape/last.koko) and [the step too far](errors/right.koko) carry two counters in neighbouring cells. The outer loop starts in cell 1 and runs 14 times. On each round the inner loop runs 31 times. Each lap moves both counters 151 places to the right. The chick ends up in cell `1 + 14 × 31 × 151 = 65,535`. Two small counters keep the run short. Writing out all 65,535 steps would make the Java method too large.

The first program reads and changes that last cell. The second reads it and steps right once, with no later access to reveal a missed bounds check.

## Record a difference

Keep the standard result in `cases.txt`. If a bird already behaves differently, check its actual result and put just the name, status and output in `deviations.txt` in that project's directory. For example, the [JavaScript CLI](../JavaScript/cli.js) encodes `ÿ` as UTF-8 and adds a line feed.

```text
arithmetic/underflow ok C3BF0A
```

The test still runs. Any change to that result fails the test. When the bird starts to follow the standard, remove the entry in the same change. Remove the file when the last difference goes away.

## Read the results

Each program counts once. An unexpected result fails the test. An exact match for a recorded difference counts as a known deviation. [ABAP](../ABAP/README.md#tests) checks the string returned by the class. Where the class cannot show how SAP GUI reads a file or writes bytes, the log explains what was not tested. A partial check only counts as `Not tested` if the parts we can check agree with the standard. All other matches count as `Conforms`.

Set `PETOOH_REPORT` to an absolute file path to collect the four counts for CI. The tests write one line in the order `Conforms`, `Known deviations`, `Not tested`, `Unexpected`, separated by spaces.
