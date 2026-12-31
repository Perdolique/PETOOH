# A long walk to the last nest 🐓

On 31 December 2026 the chick took 65,535 `Kudah` steps, then ran `Ko Kukarek Kudah`. Both versions wrote `01` and exited with code 1. One bounds check per step made `lli` miss the [test runner's](../tests/conformance.py) ten-second limit.

| Bounds checks | Bitcode bytes | Wall time for each `lli` run |
| --- | ---: | --- |
| One per step | 2,515,040 | 20.421 s, 14.656 s |
| One per run of identical steps | 2,216 | 0.033 s, 0.029 s, 0.041 s |

We kept the second version. If the last step in one direction is in bounds, every earlier step in that direction is safe too. A turn must start a new check, as the chick may already have stepped off the tape. Revisit this rule if individual moves become visible to a debugger.

## Repeat the check

We used the [Release build](../README.md#build-and-test) with CMake 4.5.2 and Clang and LLVM 23.1.8 on Ubuntu 24.04 in Docker, x86-64, AMD Ryzen 7 7800X3D. Both builds used the fixed tape from the standardisation work based on `4301648`. To reproduce the first version's bitcode, build a second copy without the `while` loop that advances `i` over identical moves in [ir.cpp](../src/ir.cpp).

Create the source with `python3 -c "from pathlib import Path; Path('chick.koko').write_bytes(b'Kudah'*65535+b'Ko Kukarek Kudah')"`. Alternate builds, starting with the second row. Run `build/pthc chick.koko -o chick.bc` and check the size with `wc -c chick.bc`. Time `lli chick.bc` from process start to exit, including JIT compilation and capturing the output. These local times cover this walk alone.
