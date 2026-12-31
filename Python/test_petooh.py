import os
import re
import subprocess
import sys
import unittest
from io import BufferedReader, BufferedWriter, BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from petooh import Interpreter, parse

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
            rb"((Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+|Invalid UTF-8 source)\r?\n",
            result.stderr,
        ):
            status = "syntax"
        else:
            self.assertRegex(
                result.stderr,
                rb"^Cannot move (left of the first|right of the last) cell\r?\n\Z",
            )
            status = "runtime"
        return status + " " + (result.stdout.hex().upper() or "-")

    def test_shared_programs(self):
        suite = Path(__file__).resolve().parents[1] / "tests"
        result = r"((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))"
        seen = set()
        passed = completed = 0
        rows = (suite / "cases.txt").read_bytes().decode("ascii").removesuffix("\n")
        for line in rows.split("\n"):
            match = re.fullmatch(r"([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) " + result, line)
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
            Path(report).write_bytes(f"{passed} {completed}\n".encode("ascii"))

    def test_repository_example(self):
        self.check_cli(EXAMPLE, output=b"PETOOH")

    def test_empty_program(self):
        self.check_program("")

    def test_separators_and_new_cells(self):
        self.check_program("Ko-Kudah\nKukarek kudah Kukarek", output=b"\x00\x01")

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
            "Kudah" * 65_535 + "Ko Kukarek Kudah",
            output=b"\x01",
            error="Cannot move right of the last cell",
        )

    def test_write_error_is_reported_once_even_at_shutdown(self):
        with EXAMPLE.open("rb") as unwritable:
            result = subprocess.run(
                [sys.executable, "-W", "error", SCRIPT, EXAMPLE],
                stdout=unwritable,
                stderr=subprocess.PIPE,
                timeout=5,
            )
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertEqual(result.stderr.splitlines(), [b"Cannot write output"])


class InterpreterTests(unittest.TestCase):
    def setUp(self):
        self.rooster = Interpreter()
        self.feed = BytesIO(b"o")
        self.output = BytesIO()
        self.enterContext(patch.object(sys, "stdin", SimpleNamespace(buffer=self.feed)))
        self.enterContext(patch.object(sys, "stdout", SimpleNamespace(buffer=self.output)))

    def test_fresh_cells_and_pointer_after_success(self):
        self.rooster.evaluate("Ko Kukarek")
        self.rooster.evaluate("Ko Kukarek")
        self.rooster.evaluate("Kudah Ko")
        self.rooster.evaluate("Kukarek")
        with self.assertRaisesRegex(ValueError, "Cannot move left"):
            self.rooster.evaluate("kudah")
        self.assertEqual(self.output.getvalue(), b"\x01\x01\x00")

    def test_syntax_error_prevents_io_and_releases_the_program(self):
        with self.assertRaisesRegex(ValueError, "Unmatched Kud"):
            self.rooster.evaluate("kukarek Kukarek Kud")
        self.assertEqual(self.feed.tell(), 0)
        self.assertEqual(self.output.getvalue(), b"")
        self.rooster.evaluate("Kukarek")
        self.assertEqual(self.output.getvalue(), b"\x00")

    def test_fresh_cells_and_output_after_run_time_error(self):
        with self.assertRaisesRegex(ValueError, "Cannot move left"):
            self.rooster.evaluate("Ko Kukarek kudah")
        self.assertEqual(self.output.getvalue(), b"\x01")
        self.rooster.evaluate("Kukarek")
        self.assertEqual(self.output.getvalue(), b"\x01\x00")

    def test_keeps_buffered_input_and_output_in_order(self):
        sys.stdin.buffer = BufferedReader(self.feed)
        sys.stdout.buffer = BufferedWriter(self.output)
        self.assertEqual(sys.stdin.buffer.peek(1), b"o")
        sys.stdout.buffer.write(b"K")
        self.rooster.evaluate("kukarek Kukarek")
        self.assertEqual(self.output.getvalue(), b"Ko")

    def test_failed_read_keeps_output_and_stops_before_next_crow(self):
        self.feed.close()
        with self.assertRaisesRegex(OSError, "Cannot read input"):
            self.rooster.evaluate("Kukarek kukarek Kukarek")
        self.assertEqual(self.output.getvalue(), b"\x00")

    def test_would_block_is_not_the_end_of_input(self):
        reader, writer = os.pipe()
        with os.fdopen(reader, "rb") as feed:
            sys.stdin.buffer = feed
            with os.fdopen(writer, "wb"):
                os.set_blocking(reader, False)
                with self.assertRaisesRegex(OSError, "Cannot read input"):
                    self.rooster.evaluate("Kukarek kukarek Kukarek")
                self.assertEqual(self.output.getvalue(), b"\x00")
            self.rooster.evaluate("kukarek Kukarek")
            self.assertEqual(self.output.getvalue(), b"\x00\x00")

    def test_failed_write_stops_before_reading_input(self):
        self.output.close()
        with self.assertRaisesRegex(OSError, "Cannot write output"):
            self.rooster.evaluate("Kukarek kukarek")
        self.assertEqual(self.feed.tell(), 0)

    def test_short_write_stops_before_reading_input(self):
        with patch.object(self.output, "write", return_value=0):
            with self.assertRaisesRegex(OSError, "Cannot write output"):
                self.rooster.evaluate("Kukarek kukarek")
        self.assertEqual(self.feed.tell(), 0)

    def test_non_zero_empty_loop_repeats_the_closing_call(self):
        source = "Ko Kudkud Kukarek"
        commands, jumps = parse(source)
        steps = []

        class TracedCommands(list):
            def __getitem__(self, pc):
                steps.append(pc)
                if len(steps) == 5:
                    raise StopIteration
                return super().__getitem__(pc)

        with patch("petooh.parse", return_value=(TracedCommands(commands), jumps)):
            with self.assertRaises(StopIteration):
                self.rooster.evaluate(source)
        self.assertEqual(steps, [0, 1, 2, 2, 2])
