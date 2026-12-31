# PETOOH compiler for Windows x64 🐓

Use the Python version in [.python-version](.python-version) and the [FASM for Windows][fasm] release used by the [Windows compiler job](../.github/workflows/tests.yml).

Keep the `INCLUDE` folder next to `FASM.EXE` and add the FASM directory to `PATH` for the tests. The tests run the [shared programs](../tests/README.md) as real Windows executables.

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

The compiler checks the whole [UTF-8 program](../SPEC.md) before calling FASM. A successful build puts the EXE next to the source. If the build fails, the previous EXE stays in its nest. The example crows `PETOOH` without a newline.

Each chick starts at cell 0 on a fresh tape of 65,536 zero bytes. `kukarek` reads one byte from standard input and stores zero at the end of the feed. `Kukarek` writes one byte to standard output. The EXE exits with code 1 if it steps off the tape or a read or write fails. Bytes already written stay in the output.

[fasm]: https://flatassembler.net/download.php
