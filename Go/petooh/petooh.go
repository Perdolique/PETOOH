// Package petooh interprets PETOOH programs.
package petooh

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"strings"
)

// Process reads a PETOOH program from r and writes one byte per Kukarek to w.
// It checks all commands and loop pairs before execution.
func Process(r io.Reader, w io.Writer) error {
	source, err := io.ReadAll(r)
	if err != nil {
		return fmt.Errorf("read program: %w", err)
	}

	code := source[:0]
	for _, b := range source {
		if strings.IndexByte("adehkKoOru", b) >= 0 {
			code = append(code, b)
		}
	}

	program, err := parse(code)
	if err != nil {
		return err
	}
	return execute(program, w)
}

type instruction struct {
	command string
	jump    int
}

func nextCommand(code []byte) string {
	for _, cmd := range []string{"Kudah", "kudah", "Ko", "kO", "Kukarek", "Kud", "kud"} {
		if bytes.HasPrefix(code, []byte(cmd)) {
			return cmd
		}
	}
	return ""
}

func parse(code []byte) ([]instruction, error) {
	var program []instruction
	var openings []int
	for len(code) > 0 {
		i := len(program)
		cmd := nextCommand(code)
		inst := instruction{command: cmd}
		switch cmd {
		case "":
			return nil, fmt.Errorf("invalid command at instruction %d", i+1)
		case "Kud":
			openings = append(openings, i)
		case "kud":
			if len(openings) == 0 {
				return nil, fmt.Errorf("unexpected kud at instruction %d", i+1)
			}
			start := openings[len(openings)-1]
			openings = openings[:len(openings)-1]
			program[start].jump = i
			inst.jump = start
		}
		program = append(program, inst)
		code = code[len(cmd):]
	}
	if len(openings) > 0 {
		return nil, fmt.Errorf("unmatched Kud at instruction %d", openings[len(openings)-1]+1)
	}
	return program, nil
}

func execute(program []instruction, w io.Writer) error {
	cells := []byte{0}
	pointer := 0
	for pc := 0; pc < len(program); pc++ {
		inst := program[pc]
		switch inst.command {
		case "Ko":
			cells[pointer]++
		case "kO":
			cells[pointer]--
		case "Kudah":
			pointer++
			if pointer == len(cells) {
				cells = append(cells, 0)
			}
		case "kudah":
			if pointer == 0 {
				return errors.New("cannot move left of the first cell")
			}
			pointer--
		case "Kukarek":
			n, err := w.Write(cells[pointer : pointer+1])
			if err != nil {
				return fmt.Errorf("write output: %w", err)
			}
			if n != 1 {
				return io.ErrShortWrite
			}
		case "Kud":
			if cells[pointer] == 0 {
				pc = inst.jump
			}
		case "kud":
			if cells[pointer] != 0 {
				pc = inst.jump
			}
		}
	}
	return nil
}
