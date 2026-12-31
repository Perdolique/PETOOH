import os
import re
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from petooh import Interpreter

SCRIPT = Path(__file__).with_name("petooh.py")
EXAMPLE = SCRIPT.parent.parent / "test.koko"
USAGE = "Usage: python petooh.py <file.koko>"


class CommandLineTests(unittest.TestCase):
    def invoke_cli(
        self, *args: Path | str, stdin: bytes = b""
    ) -> subprocess.CompletedProcess[bytes]:
        return subprocess.run(
            [sys.executable, "-W", "error", SCRIPT, *args],
            input=stdin,
            check=False,
            capture_output=True,
            timeout=5,
        )

    def check_cli(
        self, *args: Path | str, output: bytes = b"", error: str = ""
    ) -> None:
        result = self.invoke_cli(*args)
        self.assertEqual(result.returncode, 1 if error else 0, result.stderr)
        self.assertEqual(result.stdout, output)
        self.assertEqual(result.stderr.decode().splitlines(), [error] if error else [])

    def check_program(self, code: str, *, output: bytes = b"", error: str = "") -> None:
        with TemporaryDirectory() as directory:
            path = Path(directory) / "test program.koko"
            path.write_text(code, encoding="utf-8")
            self.check_cli(path, output=output, error=error)

    def run_case(self, source: Path, stdin: bytes) -> str:
        result = self.invoke_cli(source, stdin=stdin)
        self.assertIn(result.returncode, (0, 1), result.stderr)
        if result.returncode == 0:
            self.assertEqual(result.stderr, b"")
            status = "ok"
        elif re.fullmatch(
            rb"(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+",
            result.stderr.strip(),
        ):
            status = "syntax"
        else:
            self.assertIn(
                result.stderr.strip(),
                (b"Cannot move left of the first cell", b"Cannot move right of the last cell"),
            )
            status = "runtime"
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
        self.check_cli(EXAMPLE, output=b"PETOOH")

    def test_empty_program(self):
        self.check_program("")

    def test_separators_and_new_cells(self):
        self.check_program("Ko Kud-ah\nKukarek kudah Kukarek", output=b"\x00\x01")

    def test_byte_boundaries(self):
        self.check_program("kO Kukarek Ko Kukarek", output=b"\xff\x00")

    def test_increment_wraps_before_loop(self):
        self.check_program("Ko" * 256 + "Kud Kukarek kO kud Kukarek", output=b"\x00")

    def test_loop_at_end_of_input(self):
        self.check_program(
            f"Ko Kud Kudah {'Ko' * 65} Kukarek kudah kO kud", output=b"A"
        )

    def test_nested_loops(self):
        self.check_program(
            f"KoKo Kud Kudah KoKo Kud Kudah {'Ko' * 16} kudah kO kud "
            "kudah kO kud Kudah Kudah Ko Kukarek",
            output=b"A",
        )

    def test_skip_empty_and_nested_loops(self):
        self.check_program(
            f"Kudkud Kud Ko Kud Ko kud Kukarek kud {'Ko' * 65} Kukarek", output=b"A"
        )

    def test_missing_argument(self):
        self.check_cli(error=USAGE)

    def test_extra_argument(self):
        self.check_cli(EXAMPLE, "extra", error=USAGE)

    def test_missing_file(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "missing.koko"
            self.check_cli(path, error=f"Cannot read file: {path}")

    def test_directory(self):
        self.check_cli(SCRIPT.parent, error=f"Cannot read file: {SCRIPT.parent}")

    def test_file_with_trailing_slash(self):
        path = f"{EXAMPLE}/"
        self.check_cli(path, error=f"Cannot read file: {path}")

    def test_unmatched_start_before_output(self):
        self.check_program("Kukarek KudKo", error="Unmatched Kud at instruction 2")

    def test_unexpected_end(self):
        self.check_program("kud", error="Unexpected kud at instruction 1")

    def test_incomplete_command(self):
        self.check_program("KoKuka", error="Invalid command at instruction 2")

    def test_left_boundary(self):
        self.check_program("kudah", error="Cannot move left of the first cell")

    def test_right_boundary(self):
        self.check_program(
            "Kudah" * Interpreter.MAX_MEM, error="Cannot move right of the last cell"
        )


class InterpreterTests(unittest.TestCase):
    def test_empty_memory(self):
        with self.assertRaisesRegex(ValueError, "At least one cell"):
            Interpreter(maxmem=0)

    def test_state_between_calls(self):
        interpreter = Interpreter(maxmem=2)
        interpreter.evaluate("Ko Kudah Ko")
        interpreter.evaluate("Ko kudah")
        self.assertEqual(list(interpreter.cells), [1, 2])
        self.assertEqual(interpreter.cellptr, 0)

    def test_custom_memory_limit(self):
        interpreter = Interpreter(maxmem=1)
        with self.assertRaisesRegex(ValueError, "Cannot move right"):
            interpreter.evaluate("Kudah")
        self.assertEqual(interpreter.cellptr, 0)
