// Package petooh interprets PETOOH programs.
package petooh

import (
	"bytes"
	"errors"
	"fmt"
	"io"
)

// Process checks the whole source before running it on a fresh tape.
// Each kukarek reads one byte from input and each Kukarek writes one to output.
func Process(source, input io.Reader, output io.Writer) error {
	code, err := io.ReadAll(source)
	if err != nil {
		return fmt.Errorf("read program: %w", err)
	}

	program, err := parse(code)
	if err != nil {
		return err
	}
	m := machine{input: input, output: output}
	for m.pc < len(program) {
		if err := m.step(program[m.pc]); err != nil {
			return err
		}
	}
	return nil
}

type instruction struct {
	command string
	jump    int
}

func nextCommand(code []byte) string {
	for _, cmd := range []string{"Kudah", "kudah", "Ko", "kO", "Kukarek", "kukarek", "Kud", "kud"} {
		if bytes.HasPrefix(code, []byte(cmd)) {
			return cmd
		}
	}
	return ""
}

func parse(code []byte) ([]instruction, error) {
	code = bytes.TrimPrefix(code, []byte("\uFEFF"))
	var program []instruction
	var openings []int
	for {
		code = bytes.TrimLeft(code, " \t\r\n-")
		if len(code) == 0 {
			break
		}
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

type machine struct {
	cells   [65_536]byte
	pointer int
	pc      int
	input   io.Reader
	output  io.Writer
}

func (m *machine) step(inst instruction) error {
	cell := m.cells[m.pointer : m.pointer+1]
	switch inst.command {
	case "Ko":
		cell[0]++
	case "kO":
		cell[0]--
	case "Kudah":
		if m.pointer == len(m.cells)-1 {
			return errors.New("cannot move right of the last cell")
		}
		m.pointer++
	case "kudah":
		if m.pointer == 0 {
			return errors.New("cannot move left of the first cell")
		}
		m.pointer--
	case "Kukarek":
		n, err := m.output.Write(cell)
		if err != nil {
			return fmt.Errorf("write output: %w", err)
		}
		if n != 1 {
			return io.ErrShortWrite
		}
	case "kukarek":
		if err := readCell(m.input, cell); err != nil {
			return fmt.Errorf("read input: %w", err)
		}
	case "Kud":
		if cell[0] == 0 {
			m.pc = inst.jump
		}
	case "kud":
		if cell[0] != 0 {
			m.pc = inst.jump
		}
	}
	m.pc++
	return nil
}

func readCell(input io.Reader, cell []byte) error {
	for {
		n, err := input.Read(cell)
		if err == io.EOF {
			if n == 0 {
				cell[0] = 0
			}
			return nil
		}
		if err != nil || n > 0 {
			return err
		}
	}
}
