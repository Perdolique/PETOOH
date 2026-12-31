#!/usr/bin/env python3
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

COMMAND = re.compile(r"Kudah|kudah|Kukarek|kukarek|Ko|kO|Kud|kud")

HEADER = """format PE64 console
entry start
include 'win64a.inc'

ERROR_HANDLE_EOF = 38
ERROR_BROKEN_PIPE = 109

section '.bss' data readable writeable
    transferred dd ?
    tape rb 65536
    tape_end:

section '.text' code readable executable
start:
    sub rsp, 8
    invoke GetStdHandle, STD_OUTPUT_HANDLE
    mov rdi, rax
    invoke GetStdHandle, STD_INPUT_HANDLE
    mov r12, rax
    lea rbx, [tape]
    lea rbp, [tape_end]
    mov rsi, rbx
"""

FOOTER = """
    invoke ExitProcess, 0
failed:
    invoke ExitProcess, 1

proc write_byte
    invoke WriteFile, rdi, rsi, 1, transferred, 0
    test eax, eax
    jz failed
    cmp [transferred], 1
    jne failed
    ret
endp

proc read_byte
    invoke ReadFile, r12, rsi, 1, transferred, 0
    test eax, eax
    jnz .check_count
    invoke GetLastError
    cmp eax, ERROR_BROKEN_PIPE
    je .eof
    cmp eax, ERROR_HANDLE_EOF
    jne failed
.eof:
    mov byte [rsi], 0
    ret
.check_count:
    cmp [transferred], 0
    je .eof
    ret
endp

section '.idata' import data readable writeable
    library kernel32, 'KERNEL32.DLL'
    include 'api/kernel32.inc'

section '.reloc' fixups data readable discardable
    if $ = $$
        dd 0, 8
    end if
"""


def parse(code: str) -> list[str]:
    commands = []
    offset = 1 if code.startswith("\ufeff") else 0
    while offset < len(code):
        if code[offset] in " \t\r\n-":
            offset += 1
            continue
        token = COMMAND.prefixmatch(code, offset)
        if token is None:
            raise ValueError(f"Invalid command at instruction {len(commands) + 1}")
        commands.append(token[0])
        offset = token.end()
    return commands


def generate(code: str) -> str:
    lines = [HEADER]
    openings = []
    delta = 0
    for index, command in enumerate(parse(code), start=1):
        if command in ("Ko", "kO"):
            delta += 1 if command == "Ko" else -1
            continue

        if delta % 256:
            lines.append(f"    add byte [rsi], {delta % 256}")
        delta = 0

        match command:
            case "Kudah":
                lines.append("    inc rsi\n    cmp rsi, rbp\n    jae failed")
            case "kudah":
                lines.append("    dec rsi\n    cmp rsi, rbx\n    jb failed")
            case "Kukarek":
                lines.append("    call write_byte")
            case "kukarek":
                lines.append("    call read_byte")
            case "Kud":
                openings.append(index)
                lines.append(
                    f"loop_{index}:\n    cmp byte [rsi], 0\n    je end_{index}"
                )
            case "kud":
                if not openings:
                    raise ValueError(f"Unexpected kud at instruction {index}")
                start = openings.pop()
                lines.append(f"    jmp loop_{start}\nend_{start}:")

    if openings:
        raise ValueError(f"Unmatched Kud at instruction {openings[-1]}")
    lines.append(FOOTER)
    return "\n".join(lines)


def assemble(assembly: str, output: Path, directory: str | None) -> None:
    if directory is None:
        executable = shutil.which("fasm.exe")
        if not executable:
            raise FileNotFoundError("Cannot find fasm.exe")
        fasm = Path(executable)
    else:
        fasm = Path(directory) / "fasm.exe"
    fasm = fasm.resolve()
    if not fasm.is_file():
        raise FileNotFoundError("Cannot find fasm.exe")

    env = os.environ.copy()
    include = fasm.parent / "INCLUDE"
    if directory is not None or include.is_dir():
        env["INCLUDE"] = str(include)

    with TemporaryDirectory(dir=output.parent) as temp:
        work = Path(temp)
        (work / "program.asm").write_text(assembly, encoding="ascii")
        subprocess.run(
            [fasm, "program.asm", "program.exe"],
            cwd=work,
            env=env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        (work / "program.exe").replace(output)


def main() -> int:
    if len(sys.argv) not in (2, 3) or not sys.argv[1]:
        print("Usage: python petoohc.py <file.koko> [fasm-directory]", file=sys.stderr)
        return 1

    path = sys.argv[1]
    try:
        with open(path, encoding="utf-8") as source_file:
            code = source_file.read()
    except UnicodeDecodeError:
        print("Invalid UTF-8", file=sys.stderr)
        return 1
    except OSError:
        print(f"Cannot read file: {path}", file=sys.stderr)
        return 1

    source = Path(path)
    output = source.with_suffix(".exe")
    if output == source:
        print("The output would overwrite the source file", file=sys.stderr)
        return 1

    try:
        assemble(generate(code), output, sys.argv[2] if len(sys.argv) == 3 else None)
    except subprocess.CalledProcessError as error:
        print(f"FASM failed with exit code {error.returncode}", file=sys.stderr)
        return 1
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
