package petooh

import "testing"

func TestNonZeroEmptyLoopRepeatsClosingTest(t *testing.T) {
	program, err := parse([]byte("Ko Kudkud"))
	if err != nil {
		t.Fatal(err)
	}
	var m machine
	for _, want := range []int{1, 2, 2, 2} {
		if err := m.step(program[m.pc]); err != nil {
			t.Fatal(err)
		}
		if m.pc != want {
			t.Fatalf("next instruction is %d, want %d", m.pc, want)
		}
	}
}
