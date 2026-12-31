package petooh_test

import (
	"bytes"
	"errors"
	"io"
	"os"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/Ky6uk/PETOOH/Go/petooh"
)

func TestRepositoryExample(t *testing.T) {
	file, err := os.Open("../../test.koko")
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()

	var out bytes.Buffer
	if err := petooh.Process(file, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if got := out.String(); got != "PETOOH" {
		t.Fatalf("got %q, want PETOOH", got)
	}
}

func TestProcess(t *testing.T) {
	for _, tt := range []struct {
		name, source, want string
	}{
		{"empty", "", ""},
		{"separators", "\uFEFF Ko-Kudah\nKukarek\tkudah\rKukarek-", "\x00\x01"},
		{"byte underflow", "kO Kukarek Ko Kukarek", "\xff\x00"},
		{"byte overflow", strings.Repeat("Ko", 256) + "Kud Kukarek kO kud Kukarek", "\x00"},
		{"return to first cell", "Ko" + strings.Repeat("Kudah", 4096) + "Kukarek" + strings.Repeat("kudah", 4096) + "Kukarek", "\x00\x01"},
		{"loop at end", "KudahKokudahKoKudKudah" + strings.Repeat("Ko", 64) + "KukarekkudahkOkud", "A"},
		{"skip loops", "Kudkud Kud Ko Kud kudah kud Kukarek kud Ko Kukarek", "\x01"},
		{"nested loops", "KoKo Kud Kudah KoKo Kud Kudah " + strings.Repeat("Ko", 16) +
			" kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek", "A"},
		{"deep nesting", "Ko" + strings.Repeat("Kud", 4096) + "kO" + strings.Repeat("kud", 4096) + "Kukarek", "\x00"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			var out bytes.Buffer
			source := iotest.OneByteReader(strings.NewReader(tt.source))
			if err := petooh.Process(source, strings.NewReader(""), &out); err != nil {
				t.Fatal(err)
			}
			if got := out.String(); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestAllBytes(t *testing.T) {
	var out bytes.Buffer
	source := strings.NewReader(strings.Repeat("KukarekKo", 256))
	if err := petooh.Process(source, strings.NewReader(""), &out); err != nil {
		t.Fatal(err)
	}
	if out.Len() != 256 {
		t.Fatalf("got %d bytes, want 256", out.Len())
	}
	for i, b := range out.Bytes() {
		if b != byte(i) {
			t.Fatalf("got %d at index %d", b, i)
		}
	}
}

func TestInvalidProgram(t *testing.T) {
	for _, source := range []string{
		"Kudak", "kudah", "KoKudkudahkud", "kudkud", "K-🐓o",
		"Kukarek Ku", "Kukarek KudKo", "Kukarek kud", "kukarek Kukarek Kud",
	} {
		t.Run(source, func(t *testing.T) {
			input := strings.NewReader("K")
			var out bytes.Buffer
			if err := petooh.Process(strings.NewReader(source), input, &out); err == nil {
				t.Fatal("expected an error")
			}
			if input.Len() != 1 {
				t.Fatal("unexpected input read")
			}
			if out.Len() != 0 {
				t.Fatalf("unexpected output %q", out.String())
			}
		})
	}
}

func TestSourceReadError(t *testing.T) {
	r := io.MultiReader(strings.NewReader("Kukarek Ko"), iotest.ErrReader(io.ErrUnexpectedEOF))
	var out bytes.Buffer
	if err := petooh.Process(r, strings.NewReader(""), &out); !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Fatalf("got %v, want the reader error", err)
	}
	if out.Len() != 0 {
		t.Fatalf("unexpected output %q", out.String())
	}
}

func TestInputByteWithEOF(t *testing.T) {
	input := iotest.DataErrReader(strings.NewReader("K"))
	var out bytes.Buffer
	err := petooh.Process(strings.NewReader("kukarek Kukarek kukarek Kukarek"), input, &out)
	if err != nil || out.String() != "K\x00" {
		t.Fatalf("got %q, %v, want K followed by zero", out.Bytes(), err)
	}
}

func TestInputReadError(t *testing.T) {
	for _, input := range []io.Reader{
		iotest.ErrReader(io.ErrUnexpectedEOF),
		iotest.DataErrReader(io.MultiReader(strings.NewReader("K"), iotest.ErrReader(io.ErrUnexpectedEOF))),
	} {
		var out bytes.Buffer
		err := petooh.Process(strings.NewReader("Kukarek kukarek Kukarek"), input, &out)
		if !errors.Is(err, io.ErrUnexpectedEOF) || out.String() != "\x00" {
			t.Fatalf("got %q, %v, want one zero byte and a read error", out.Bytes(), err)
		}
	}
}

type failedWriter struct{ err error }

func (w failedWriter) Write([]byte) (int, error) {
	return 0, w.err
}

func TestWriteError(t *testing.T) {
	input := strings.NewReader("K")
	err := petooh.Process(strings.NewReader("Kukarek kukarek"), input, failedWriter{io.ErrClosedPipe})
	if !errors.Is(err, io.ErrClosedPipe) {
		t.Fatalf("got %v, want the writer error", err)
	}
	if input.Len() != 1 {
		t.Fatal("read input after a failed write")
	}
}

func TestShortWrite(t *testing.T) {
	err := petooh.Process(strings.NewReader("Kukarek"), strings.NewReader(""), failedWriter{})
	if !errors.Is(err, io.ErrShortWrite) {
		t.Fatalf("got %v, want a short write error", err)
	}
}
