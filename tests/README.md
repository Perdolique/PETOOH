# One test nest for the flock 🐣

Run the usual tests in any [implementation](../README.md#pick-a-bird). Each bird runs the same [programs](cases.txt) on a fresh tape. The expected results come from the [language standard](../SPEC.md), including its [eight starter checks](../SPEC.md#conformance). Keep tests that need a broken pipe or a failing reader in the projects that can set them up.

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

[The last nest](tape/last.koko) and [the step too far](errors/right.koko) carry two counters in neighbouring cells. The outer loop starts in cell 1 and runs 14 times. On each round the inner loop runs 31 times. Each lap moves both counters 151 places to the right. The chick ends up in cell `1 + 14 × 31 × 151 = 65,535`. Two small counters save us from writing out all 65,535 steps.

The first program reads and changes that last cell. The second reads it and steps right once, with no later access to reveal a missed bounds check.

## Add a bird

1. Give the bird its own folder at the repository root. Link its guide from [Pick a bird](../README.md#pick-a-bird).
2. Run every row in [cases.txt](cases.txt) as part of the project's usual test command. Count each row once, even if the chick runs on more than one target. Check the status and every byte, including output before a run-time error. Fail on any difference, duplicate name, missing file or invalid row.
3. When `PETOOH_REPORT` is set, write one line to that path after checking the whole suite. Use an absolute path because test runners can change folders. Give the number passed and the number checked in decimal, with one space between them. For example, `44 45` means one chick strayed. The tests must still fail.
4. In the [workflow](../.github/workflows/tests.yml), register the folder in `changes`, add the test job and include its job ID in the `needs` list for `conformance`. Use the lower-case folder name for the job ID or add a mapping in the summary. Reuse the report and collection steps.

The workflow checks every top-level folder in Git. Register a shared folder alongside `examples` and `tests` only if it holds no implementation.

## Read the results

The `PETOOH conformance` table shows the score and job status for each selected bird. A green check needs both a successful job and a full score against the current suite. A missing, incomplete or invalid report fails the check. [ABAP](../ABAP/README.md#tests) runs the shared programs on the translated interpreter class. CI does not run SAP GUI.
