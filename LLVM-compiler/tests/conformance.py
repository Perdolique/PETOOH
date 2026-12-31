import os
import re
import signal
import subprocess
import sys
import time
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

SUITE = Path(__file__).resolve().parents[2] / "tests"
SYNTAX = re.compile(
    rb"(?:(?:Illegal character|Unopened loop|Unclosed loop) at line \d+:\d+\r?\n)+"
)


def limit_cpu():
    import resource

    resource.setrlimit(resource.RLIMIT_CPU, (1, 1))


def windows_user_time(process):
    import ctypes

    times = [ctypes.c_ulonglong() for _ in range(4)]
    if not ctypes.windll.kernel32.GetProcessTimes(
        ctypes.c_void_p(int(process._handle)), *(ctypes.byref(t) for t in times)
    ):
        raise ctypes.WinError()
    return times[3].value


class CompilerTests(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.directory = Path(work.name)
        self.source = self.directory / "chick.koko"
        self.bitcode = self.directory / "chick.bc"
        self.native = self.directory / ("chick.exe" if os.name == "nt" else "chick")

    def compile(self, source, stdin=None):
        self.bitcode.unlink(missing_ok=True)
        result = subprocess.run(
            [COMPILER, source, "-o", self.bitcode],
            stdin=stdin, capture_output=True, timeout=10,
        )
        self.assertEqual(result.stdout, b"")
        if result.returncode == 1 and SYNTAX.fullmatch(result.stderr):
            self.assertFalse(self.bitcode.exists())
            return []
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stderr, b"")
        self.native.unlink(missing_ok=True)
        subprocess.run(
            [CLANG, "-O2", self.bitcode, "-o", self.native], check=True, timeout=10
        )
        return [[LLI, self.bitcode], [self.native]]

    def run_case(self, source, data):
        programs = self.compile(source)
        if not programs:
            return "syntax -"
        results = []
        for program in programs:
            run = subprocess.run(program, input=data, capture_output=True, timeout=10)
            self.assertIn(run.returncode, (0, 1), run.stderr)
            self.assertEqual(run.stderr, b"")
            status = "runtime" if run.returncode else "ok"
            results.append(status + " " + (run.stdout.hex().upper() or "-"))
        lli, native = results
        return lli if lli == native else f"lli: {lli}, native: {native}"

    def test_shared_programs(self):
        path = r"[\w-]+(?:/[\w-]+)*"
        result = r"((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))"
        row = re.compile(rf"({path}) (-|{path}\.in) {result}")
        cases = (SUITE / "cases.txt").read_bytes().decode("ascii").removesuffix("\n")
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
                stdin = b"" if data == "-" else (SUITE / data).read_bytes()
                actual = self.run_case(SUITE / f"{name}.koko", stdin)
                print(f"{name}: expected {expected}, got {actual}")
                completed += 1
                self.assertEqual(actual, expected)
                passed += 1

        report = os.environ.get("PETOOH_REPORT")
        if report and completed == len(seen):
            Path(report).write_text(f"{passed} {completed}\n", encoding="ascii")

    def test_syntax_error_preserves_input(self):
        self.source.write_bytes(b"kukarek Kukarek Kud")
        with self.source.open("rb") as feed:
            self.assertEqual(self.compile(self.source, stdin=feed), [])
            self.assertEqual(feed.tell(), 0)

    def test_long_walk_stops_before_turning_back(self):
        self.source.write_bytes(b"Kudah" * 65535 + b"Ko Kukarek Kudah kudah Kukarek")
        self.assertEqual(self.run_case(self.source, b""), "runtime 01")

    def test_io_failures(self):
        self.source.write_bytes(b"Kukarek kukarek Kukarek")
        programs = self.compile(self.source)
        self.assertTrue(programs)
        for program in programs:
            with self.subTest(program=program, failure="read"):
                with (self.directory / "feed").open("wb") as write_only:
                    run = subprocess.run(
                        program, stdin=write_only, capture_output=True, timeout=10
                    )
                self.assertEqual(run.returncode, 1, run.stderr)
                self.assertEqual(run.stdout, b"\0")
            with self.subTest(program=program, failure="write"):
                with self.source.open("rb") as feed, self.source.open("rb") as read_only:
                    run = subprocess.run(program, stdin=feed, stdout=read_only, timeout=10)
                    self.assertEqual(feed.tell(), 0)
                self.assertEqual(run.returncode, 1)

    def test_nonzero_empty_loop_keeps_running(self):
        self.source.write_bytes(b"Ko Kukarek Kudkud Kukarek")
        programs = self.compile(self.source)
        self.assertTrue(programs)
        for program in programs:
            with self.subTest(program=program):
                if os.name == "nt":
                    self.check_windows_loop(program)
                    continue
                run = subprocess.run(
                    program, capture_output=True, preexec_fn=limit_cpu, timeout=10
                )
                self.assertEqual(run.stdout, b"\x01")
                self.assertEqual(run.returncode, -signal.SIGKILL, run.stderr)

    def check_windows_loop(self, program):
        output = self.directory / "crow"
        with output.open("wb") as stdout, subprocess.Popen(program, stdout=stdout) as chick:
            try:
                deadline = time.monotonic() + 10
                while output.stat().st_size == 0:
                    self.assertIsNone(chick.poll())
                    self.assertLess(time.monotonic(), deadline)
                    time.sleep(0.01)
                before = windows_user_time(chick)
                while windows_user_time(chick) == before:
                    self.assertIsNone(chick.poll())
                    self.assertLess(time.monotonic(), deadline)
                    time.sleep(0.01)
                self.assertIsNone(chick.poll())
            finally:
                chick.kill()
        self.assertEqual(output.read_bytes(), b"\x01")


if __name__ == "__main__":
    COMPILER, LLI, CLANG = sys.argv[1:]
    unittest.main(argv=[sys.argv[0]])
