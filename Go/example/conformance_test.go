package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"
)

const suite = "../../tests"
const resultPattern = `((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))`

var syntaxError = regexp.MustCompile(`^(invalid command|unexpected kud|unmatched Kud) at instruction [0-9]+\n$`)

func runCase(t *testing.T, cli, name, input string) string {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, cli, filepath.Join(suite, name+".koko"))
	if input != "-" {
		data, err := os.ReadFile(filepath.Join(suite, input))
		if err != nil {
			t.Fatal(err)
		}
		cmd.Stdin = bytes.NewReader(data)
	}
	var out, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &out, &stderr
	err := cmd.Run()
	status := "ok"
	if err != nil {
		failure, ok := errors.AsType[*exec.ExitError](err)
		switch {
		case !ok || failure.ExitCode() != 1:
			t.Fatalf("CLI failed: %v: %s", err, stderr.String())
		case syntaxError.Match(stderr.Bytes()):
			status = "syntax"
		case stderr.String() == "cannot move left of the first cell\n":
			status = "runtime"
		default:
			t.Fatalf("Unexpected error: %s", stderr.String())
		}
	} else if stderr.Len() != 0 {
		t.Fatalf("Unexpected error: %s", stderr.String())
	}

	if out.Len() == 0 {
		return status + " -"
	}
	return fmt.Sprintf("%s %X", status, out.Bytes())
}

func TestConformance(t *testing.T) {
	cli := filepath.Join(t.TempDir(), "chick.exe")
	if output, err := exec.CommandContext(t.Context(), "go", "build", "-o", cli, ".").CombinedOutput(); err != nil {
		t.Fatalf("Build failed: %v: %s", err, output)
	}

	known := make(map[string]string)
	deviations, err := os.ReadFile("../deviations.txt")
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	deviation := regexp.MustCompile(`^([\w-]+(?:/[\w-]+)*) ` + resultPattern + "$")
	for line := range strings.Lines(string(deviations)) {
		row := deviation.FindStringSubmatch(strings.TrimRight(line, "\r\n"))
		if row == nil || known[row[1]] != "" {
			t.Fatalf("Invalid or duplicate deviation: %s", line)
		}
		known[row[1]] = row[2]
	}

	cases, err := os.ReadFile(filepath.Join(suite, "cases.txt"))
	if err != nil {
		t.Fatal(err)
	}
	seen := make(map[string]bool)
	var conforms, differences, unexpected int
	program := regexp.MustCompile(`^([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) ` + resultPattern + "$")
	for line := range strings.Lines(string(cases)) {
		row := program.FindStringSubmatch(strings.TrimRight(line, "\r\n"))
		if row == nil || seen[row[1]] {
			t.Fatalf("Invalid or duplicate case: %s", line)
		}
		name, input, standard := row[1], row[2], row[3]
		seen[name] = true
		expected, differs := known[name]
		if expected == standard {
			t.Fatalf("Remove stale deviation: %s", name)
		}
		if !differs {
			expected = standard
		}
		delete(known, name)
		t.Run(name, func(t *testing.T) {
			actual := runCase(t, cli, name, input)
			t.Logf("%s: expected %s, got %s", name, expected, actual)
			switch {
			case actual != expected:
				unexpected++
				t.Fail()
			case differs:
				differences++
			default:
				conforms++
			}
		})
	}
	if len(seen) == 0 || len(known) != 0 {
		t.Fatalf("Empty suite or unknown deviations: %v", known)
	}
	if file := os.Getenv("PETOOH_REPORT"); file != "" {
		counts := fmt.Sprintf("%d %d 0 %d\n", conforms, differences, unexpected)
		if err := os.WriteFile(file, []byte(counts), 0o600); err != nil {
			t.Fatal(err)
		}
	}
}
