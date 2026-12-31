import os
import re
import shutil
import subprocess
import sys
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

    def invoke_compiler(self, *args: Path | str) -> subprocess.CompletedProcess[bytes]:
        return subprocess.run(
            [sys.executable, "-W", "error", COMPILER, *args],
            cwd=self.directory,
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
                rb"(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+",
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
        result = r"((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))"
        known = {}
        deviations = Path(__file__).with_name("deviations.txt")
        if deviations.exists():
            for line in deviations.read_text("ascii").splitlines():
                match = re.fullmatch(r"([\w-]+(?:/[\w-]+)*) " + result, line)
                self.assertIsNotNone(match, line)
                name, value = match.groups()
                self.assertNotIn(name, known)
                known[name] = value

        seen = set()
        conforms = differences = unexpected = 0
        for line in (suite / "cases.txt").read_text("ascii").splitlines():
            match = re.fullmatch(r"([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) " + result, line)
            self.assertIsNotNone(match, line)
            name, data, standard = match.groups()
            self.assertNotIn(name, seen)
            seen.add(name)
            deviation = known.pop(name, None)
            self.assertNotEqual(deviation, standard, f"Remove stale deviation: {name}")
            expected = deviation or standard
            with self.subTest(program=name):
                stdin = b"" if data == "-" else (suite / data).read_bytes()
                actual = self.run_case(suite / f"{name}.koko", stdin)
                print(f"{name}: expected {expected}, got {actual}")
                if actual != expected:
                    unexpected += 1
                elif deviation:
                    differences += 1
                else:
                    conforms += 1
                self.assertEqual(actual, expected)

        self.assertTrue(seen, "Empty PETOOH test suite")
        self.assertFalse(known, f"Unknown deviations: {list(known)}")
        report = os.environ.get("PETOOH_REPORT")
        if report and conforms + differences + unexpected == len(seen):
            Path(report).write_text(
                f"{conforms} {differences} 0 {unexpected}\n", encoding="ascii"
            )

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

    def test_empty_program(self):
        self.check_program("", b"")

    def test_separators_and_memory_on_both_sides(self):
        self.check_program(
            "Ko Kud-ah\nKukarek kudah kudah Kukarek Ko Ko Kukarek Kudah Kukarek",
            b"\0\0\2\1",
        )

    def test_all_bytes_including_percent_and_newline(self):
        self.check_program("KukarekKo" * 256, bytes(range(256)))

    def test_write_failure(self):
        self.source.write_bytes(b"Kukarek")
        self.compile(self.source)
        with self.source.open("rb") as read_only:
            result = subprocess.run(
                [self.exe], stdout=read_only, check=False, timeout=5
            )
        self.assertEqual(result.returncode, 1)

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

    def test_left_boundary(self):
        self.check_program("kudah" * 32767 + "Ko Kukarek kudah", b"\x01", 1)

    def test_right_boundary(self):
        self.check_program("Kudah" * 32767 + "Ko Kukarek Kudah", b"\x01", 1)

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
