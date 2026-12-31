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
		case stderr.String() == "cannot move left of the first cell\n",
			stderr.String() == "cannot move right of the last cell\n":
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

	t.Run("broken pipe", func(t *testing.T) {
		reader, writer, err := os.Pipe()
		if err != nil {
			t.Fatal(err)
		}
		defer writer.Close()
		if err := reader.Close(); err != nil {
			t.Fatal(err)
		}

		cmd := exec.CommandContext(t.Context(), cli, filepath.Join(suite, "tape/initial.koko"))
		var stderr bytes.Buffer
		cmd.Stdout, cmd.Stderr = writer, &stderr
		failure, ok := errors.AsType[*exec.ExitError](cmd.Run())
		if !ok || failure.ExitCode() != 1 || stderr.String() != "Cannot write output.\n" {
			t.Fatalf("Broken pipe: got %v, %q", failure, stderr.String())
		}
	})

	cases, err := os.ReadFile(filepath.Join(suite, "cases.txt"))
	if err != nil {
		t.Fatal(err)
	}
	seen := make(map[string]bool)
	var passed, completed int
	const path = `[\w-]+(?:/[\w-]+)*`
	program := regexp.MustCompile(`^(` + path + `) (-|` + path + `\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))(?:\r?\n)?$`)
	for line := range strings.Lines(string(cases)) {
		row := program.FindStringSubmatch(line)
		if row == nil || seen[row[1]] {
			t.Fatalf("Invalid or duplicate case: %s", line)
		}
		name, input, expected := row[1], row[2], row[3]
		seen[name] = true
		t.Run(name, func(t *testing.T) {
			actual := runCase(t, cli, name, input)
			completed++
			t.Logf("%s: expected %s, got %s", name, expected, actual)
			if actual != expected {
				t.Fail()
			} else {
				passed++
			}
		})
	}
	if len(seen) == 0 {
		t.Fatal("Empty PETOOH test suite")
	}
	if file := os.Getenv("PETOOH_REPORT"); file != "" && completed == len(seen) {
		counts := fmt.Sprintf("%d %d\n", passed, completed)
		if err := os.WriteFile(file, []byte(counts), 0o600); err != nil {
			t.Fatal(err)
		}
	}
}
