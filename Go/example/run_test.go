package main

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestRun(t *testing.T) {
	dir := t.TempDir()
	broken := filepath.Join(dir, "bad loop.koko")
	if err := os.WriteFile(broken, []byte("Kukarek KudKo"), 0o600); err != nil {
		t.Fatal(err)
	}

	const sample = "../../test.koko"
	const usage = "Usage: petooh <file.koko>\n"
	for _, tt := range []struct {
		name           string
		args           []string
		status         int
		stdout, stderr string
	}{
		{"example", []string{sample}, 0, "PETOOH", ""},
		{"help", []string{"--help"}, 0, usage, ""},
		{"missing argument", nil, 1, "", usage},
		{"extra argument", []string{sample, sample}, 1, "", usage},
		{"unknown flag", []string{"-x"}, 1, "", usage},
		{"missing file", []string{filepath.Join(dir, "missing.koko")}, 1, "", "Cannot open the program file.\n"},
		{"directory", []string{dir}, 1, "", "Cannot read the program file.\n"},
		{"unmatched loop", []string{broken}, 1, "", "unmatched Kud at instruction 2\n"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			var out, errOut bytes.Buffer
			status := run(tt.args, bytes.NewReader(nil), &out, &errOut)
			if status != tt.status || out.String() != tt.stdout || errOut.String() != tt.stderr {
				t.Fatalf("got (%d, %q, %q), want (%d, %q, %q)", status, out.String(), errOut.String(), tt.status, tt.stdout, tt.stderr)
			}
		})
	}
}

func TestClosedStandardStreams(t *testing.T) {
	closed, err := os.CreateTemp(t.TempDir(), "closed")
	if err != nil {
		t.Fatal(err)
	}
	if err := closed.Close(); err != nil {
		t.Fatal(err)
	}

	for _, tt := range []struct{ file, want string }{
		{"../../tests/io/echo.koko", "Cannot read input.\n"},
		{"../../tests/tape/initial.koko", "Cannot write output.\n"},
	} {
		var stderr bytes.Buffer
		status := run([]string{tt.file}, closed, closed, &stderr)
		if status != 1 || stderr.String() != tt.want {
			t.Fatalf("%s: got (%d, %q), want (1, %q)", tt.file, status, stderr.String(), tt.want)
		}
	}
}
