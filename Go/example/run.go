package main

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"syscall"

	"github.com/Ky6uk/PETOOH/Go/petooh"
)

func main() {
	signal.Ignore(syscall.SIGPIPE)
	os.Exit(run(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}

func run(args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	const usage = "Usage: petooh <file.koko>"
	flags := flag.NewFlagSet("petooh", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	err := flags.Parse(args)
	if errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(stdout, usage)
		return 0
	}
	if err != nil || flags.NArg() != 1 || flags.Arg(0) == "" {
		fmt.Fprintln(stderr, usage)
		return 1
	}

	file, err := os.Open(flags.Arg(0))
	if err != nil {
		fmt.Fprintln(stderr, "Cannot open the program file.")
		return 1
	}
	defer file.Close()

	if err := petooh.Process(file, stdin, stdout); err != nil {
		pathErr, ok := errors.AsType[*os.PathError](err)
		switch {
		case ok && pathErr.Op == "read" && pathErr.Path == file.Name():
			fmt.Fprintln(stderr, "Cannot read the program file.")
		case ok && pathErr.Op == "read":
			fmt.Fprintln(stderr, "Cannot read input.")
		case ok && pathErr.Op == "write":
			fmt.Fprintln(stderr, "Cannot write output.")
		default:
			fmt.Fprintln(stderr, err)
		}
		return 1
	}
	return 0
}
