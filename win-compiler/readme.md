# PETOOH compiler for Windows x64

Use the Python version in [.python-version](.python-version) and the [FASM for Windows][fasm] release used by the [Windows compiler job](../.github/workflows/tests.yml).

Keep the `INCLUDE` folder next to `FASM.EXE`.

Add the directory containing `FASM.EXE` to `PATH` for the tests.

Run these commands from `win-compiler` in PowerShell.

```powershell
python -m unittest
python petoohc.py ..\test.koko
..\test.exe
```

You can also pass the FASM directory as the second argument.

```powershell
python petoohc.py ..\test.koko C:\Tools\FASM
```

The compiler writes the EXE next to the source file after a successful build.

The example prints `PETOOH` without a newline and exits without waiting for input.

The program starts in the middle of 65,535 cells.

It exits with code 1 if the pointer leaves the tape or a write fails.

[fasm]: https://flatassembler.net/download.php
