import ctypes
import os
import re
import shutil
import subprocess
import sys
import time
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

COMPILER = Path(__file__).with_name("petoohc.py")
EXAMPLE = COMPILER.parent.parent / "test.koko"
USAGE = "Usage: python petoohc.py <file.koko> [fasm-directory]"


class CompilerTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory(prefix="petooh test ")
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        self.source = self.directory / "my program.koko"
        self.exe = self.source.with_suffix(".exe")

    def invoke_compiler(
        self, *args: Path | str, stdin=None
    ) -> subprocess.CompletedProcess[bytes]:
        return subprocess.run(
            [sys.executable, "-W", "error", COMPILER, *args],
            cwd=self.directory,
            stdin=stdin,
            capture_output=True,
            check=False,
            timeout=30,
        )

    def compile(self, *args: Path | str, error: str = "") -> None:
        result = self.invoke_compiler(*args)
        self.assertEqual(result.returncode, 1 if error else 0, result.stderr)
        self.assertEqual(result.stdout, b"")
        if error:
            self.assertIn(error, result.stderr.decode().splitlines())
            self.assertNotIn(b"Traceback", result.stderr)
        else:
            self.assertEqual(result.stderr, b"")

    def run_exe(self, output: bytes, status: int = 0) -> None:
        result = subprocess.run(
            [self.exe],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            check=False,
            timeout=5,
        )
        self.assertEqual(result.returncode, status, result.stderr)
        self.assertEqual(result.stdout, output)
        self.assertEqual(result.stderr, b"")

    def check_program(self, code: str, output: bytes, status: int = 0) -> None:
        self.source.write_text(code, encoding="utf-8")
        self.compile(self.source)
        self.run_exe(output, status)

    def check_invalid(self, code: str, error: str) -> None:
        self.source.write_text(code, encoding="utf-8")
        self.compile(self.source, error=error)
        self.assertFalse(self.exe.exists())

    def run_case(self, source: Path, stdin: bytes) -> str:
        with TemporaryDirectory(dir=self.directory) as work:
            program = Path(work) / "chick.koko"
            shutil.copyfile(source, program)
            compiler = self.invoke_compiler(program)
            self.assertEqual(compiler.stdout, b"")
            if compiler.returncode == 1 and re.fullmatch(
                rb"Invalid UTF-8|(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+",
                compiler.stderr.strip(),
            ):
                self.assertFalse(program.with_suffix(".exe").exists())
                return "syntax -"
            self.assertEqual(compiler.returncode, 0, compiler.stderr)
            self.assertEqual(compiler.stderr, b"")
            result = subprocess.run(
                [program.with_suffix(".exe")],
                input=stdin,
                capture_output=True,
                timeout=5,
            )
            self.assertIn(result.returncode, (0, 1))
            self.assertEqual(result.stderr, b"")
            status = "runtime" if result.returncode else "ok"
            return status + " " + (result.stdout.hex().upper() or "-")

    def test_shared_programs(self):
        suite = Path(__file__).resolve().parents[1] / "tests"
        path = r"[\w-]+(?:/[\w-]+)*"
        result = r"((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))"
        row = re.compile(rf"({path}) (-|{path}\.in) {result}")
        cases = (suite / "cases.txt").read_bytes().decode("ascii").removesuffix("\n")
        self.assertTrue(cases, "Empty PETOOH test suite")
        seen = set()
        passed = completed = 0
        for line in cases.split("\n"):
            match = row.fullmatch(line)
            self.assertIsNotNone(match, line)
            name, data, expected = match.groups()
            self.assertNotIn(name, seen)
            seen.add(name)
            with self.subTest(program=name):
                stdin = b"" if data == "-" else (suite / data).read_bytes()
                actual = self.run_case(suite / f"{name}.koko", stdin)
                print(f"{name}: expected {expected}, got {actual}")
                completed += 1
                self.assertEqual(actual, expected)
                passed += 1

        report = os.environ.get("PETOOH_REPORT")
        if report and completed == len(seen):
            Path(report).write_text(f"{passed} {completed}\n", encoding="ascii")

    def test_repository_example(self):
        shutil.copyfile(EXAMPLE, self.source)
        self.compile(self.source)
        image = self.exe.read_bytes()
        pe = int.from_bytes(image[0x3C:0x40], "little")
        self.assertEqual(image[pe : pe + 6], b"PE\0\0\x64\x86")
        self.run_exe(b"PETOOH")
        self.assertEqual(set(self.directory.iterdir()), {self.source, self.exe})

    def test_explicit_fasm_directory(self):
        fasm = shutil.which("fasm.exe")
        self.assertIsNotNone(fasm, "Put the Windows FASM distribution on PATH")
        self.source.write_text("Ko Kukarek", encoding="ascii")
        self.compile(self.source, Path(fasm).parent)
        self.run_exe(b"\x01")

    def test_syntax_error_preserves_input_and_previous_exe(self):
        self.check_program("Ko Kukarek", b"\x01")
        image = self.exe.read_bytes()
        self.source.write_bytes(b"kukarek Kukarek Kud")
        with self.source.open("rb") as feed:
            result = self.invoke_compiler(self.source, stdin=feed)
            self.assertEqual(feed.tell(), 0)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(result.stdout, b"")
        self.assertIn(b"Unmatched Kud", result.stderr)
        self.assertEqual(self.exe.read_bytes(), image)

    def test_read_failure_preserves_output(self):
        self.source.write_bytes(b"Kukarek kukarek Kukarek")
        self.compile(self.source)
        with (self.directory / "feed").open("wb") as write_only:
            result = subprocess.run(
                [self.exe], stdin=write_only, capture_output=True, timeout=5
            )
        self.assertEqual(result.returncode, 1)
        self.assertEqual(result.stdout, b"\0")

    def test_write_failure_stops_before_read(self):
        self.source.write_bytes(b"Kukarek kukarek")
        self.compile(self.source)
        with self.source.open("rb") as read_only, self.source.open("rb") as feed:
            result = subprocess.run(
                [self.exe], stdin=feed, stdout=read_only, timeout=5
            )
            self.assertEqual(feed.tell(), 0)
        self.assertEqual(result.returncode, 1)

    def test_file_input_and_repeated_eof(self):
        self.source.write_bytes(b"kukarek Kukarek " * 258)
        self.compile(self.source)
        feed = self.directory / "feed"
        feed.write_bytes(bytes(range(256)))
        with feed.open("rb") as stdin:
            result = subprocess.run([self.exe], stdin=stdin, capture_output=True, timeout=5)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, bytes(range(256)) + b"\0\0")

    def test_long_walk_stops_before_turning_back(self):
        self.check_program("Kudah" * 65535 + "Ko Kukarek Kudah kudah Kukarek", b"\x01", 1)

    def test_large_runs_and_wraparound(self):
        self.check_program("kO" * 513 + "Kukarek" + "Ko" * 257 + "Kukarek", b"\xff\0")

    def test_loop_at_end_of_input(self):
        self.check_program(f"Ko Kud Kudah {'Ko' * 65} Kukarek kudah kO kud", b"A")

    def test_nested_loops(self):
        self.check_program(
            f"KoKo Kud Kudah KoKo Kud Kudah {'Ko' * 16} kudah kO kud "
            "kudah kO kud Kudah Kudah Ko Kukarek",
            b"A",
        )

    def test_skip_empty_and_nested_loops(self):
        self.check_program("Kudkud Kud Ko Kud Ko kud Kukarek kud Ko Kukarek", b"\x01")

    def test_nonzero_empty_loop_keeps_running(self):
        self.source.write_bytes(b"Ko Kukarek Kudkud Kukarek")
        self.compile(self.source)
        output = self.directory / "crow"
        with output.open("wb") as stdout, subprocess.Popen([self.exe], stdout=stdout) as chick:
            try:
                deadline = time.monotonic() + 5
                while output.stat().st_size == 0:
                    self.assertIsNone(chick.poll())
                    self.assertLess(time.monotonic(), deadline)
                    time.sleep(0.01)
                before = self.user_time(chick)
                while self.user_time(chick) == before:
                    self.assertIsNone(chick.poll())
                    self.assertLess(time.monotonic(), deadline)
                    time.sleep(0.01)
                self.assertIsNone(chick.poll())
            finally:
                chick.kill()
        self.assertEqual(output.read_bytes(), b"\x01")

    def user_time(self, process):
        times = [ctypes.c_ulonglong() for _ in range(4)]
        if not ctypes.windll.kernel32.GetProcessTimes(
            ctypes.c_void_p(int(process._handle)), *(ctypes.byref(t) for t in times)
        ):
            raise ctypes.WinError()
        return times[3].value

    def test_unmatched_start(self):
        self.check_invalid("Kukarek KudKo", "Unmatched Kud at instruction 2")

    def test_unexpected_end(self):
        self.check_invalid("kud", "Unexpected kud at instruction 1")

    def test_incomplete_command(self):
        self.check_invalid("KoKuka", "Invalid command at instruction 2")

    def test_missing_argument(self):
        self.compile(error=USAGE)

    def test_extra_argument(self):
        self.compile(self.source, self.directory, self.directory, error=USAGE)

    def test_missing_file(self):
        self.compile(self.source, error=f"Cannot read file: {self.source}")

    def test_file_with_trailing_slash_preserves_previous_build(self):
        self.source.write_bytes(b"Ko")
        self.exe.write_bytes(b"previous build")
        path = f"{self.source}/"
        self.compile(path, error=f"Cannot read file: {path}")
        self.assertEqual(self.exe.read_bytes(), b"previous build")

    def test_source_cannot_overwrite_itself(self):
        self.exe.write_bytes(b"Ko")
        self.compile(self.exe, error="The output would overwrite the source file")
        self.assertEqual(self.exe.read_bytes(), b"Ko")

    def test_missing_assembler(self):
        self.source.write_bytes(b"Ko")
        self.compile(self.source, self.directory, error="Cannot find fasm.exe")
        self.assertFalse(self.exe.exists())

    def test_assembler_failure_preserves_previous_files(self):
        self.source.write_bytes(b"Ko")
        self.exe.write_bytes(b"previous build")
        asm = self.source.with_suffix(".asm")
        asm.write_bytes(b"unrelated file")
        shutil.copyfile(shutil.which("fasm.exe"), self.directory / "fasm.exe")
        self.compile(self.source, self.directory, error="FASM failed with exit code 2")
        self.assertEqual(self.exe.read_bytes(), b"previous build")
        self.assertEqual(asm.read_bytes(), b"unrelated file")
