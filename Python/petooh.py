import re
import sys

TOKEN = re.compile(r"(?P<gap>[ \t\r\n-]+)|Kudah|kudah|Kukarek|kukarek|Ko|kO|Kud|kud")


def parse(code: str) -> tuple[list[str], dict[int, int]]:
    commands = []
    openings = []
    jumps = {}
    offset = 1 if code.startswith("\ufeff") else 0

    while offset < len(code):
        index = len(commands)
        token = TOKEN.prefixmatch(code, offset)
        if token is None:
            raise ValueError(f"Invalid command at instruction {index + 1}")
        offset = token.end()
        if token.lastgroup == "gap":
            continue

        command = token[0]
        if command == "Kud":
            openings.append(index)
        elif command == "kud":
            if not openings:
                raise ValueError(f"Unexpected kud at instruction {index + 1}")
            start = openings.pop()
            jumps[start] = index
            jumps[index] = start

        commands.append(command)

    if openings:
        raise ValueError(f"Unmatched Kud at instruction {openings[-1] + 1}")
    return commands, jumps


def read_byte() -> int:
    try:
        data = sys.stdin.buffer.read(1)
    except (AttributeError, OSError, ValueError) as error:
        raise OSError("Cannot read input") from error
    if data is None:
        raise OSError("Cannot read input")
    return data[0] if data else 0


def write_byte(value: int) -> None:
    try:
        output = sys.stdout.buffer
        output.flush()
        # A buffered write could be retried on exit after a failed flush.
        written = getattr(output, "raw", output).write(bytes([value]))
    except (AttributeError, OSError, ValueError) as error:
        raise OSError("Cannot write output") from error
    if written != 1:
        raise OSError("Cannot write output")


class Interpreter:
    def evaluate(self, code: str) -> None:
        self.cells = bytearray(65_536)
        self.cellptr = 0
        commands, jumps = parse(code)
        pc = 0
        while pc < len(commands):
            pointer = self.cellptr
            value = self.cells[pointer]
            match commands[pc]:
                case "Ko":
                    self.cells[pointer] = (value + 1) % 256
                case "kO":
                    self.cells[pointer] = (value - 1) % 256
                case "Kudah":
                    if pointer + 1 == len(self.cells):
                        raise ValueError("Cannot move right of the last cell")
                    self.cellptr += 1
                case "kudah":
                    if pointer == 0:
                        raise ValueError("Cannot move left of the first cell")
                    self.cellptr -= 1
                case "Kukarek":
                    write_byte(value)
                case "kukarek":
                    self.cells[pointer] = read_byte()
                case "Kud" if value == 0:
                    pc = jumps[pc]
                case "kud" if value != 0:
                    pc = jumps[pc]
            pc += 1


def main() -> int:
    if len(sys.argv) != 2 or not sys.argv[1]:
        print("Usage: python petooh.py <file.koko>", file=sys.stderr)
        return 1

    path = sys.argv[1]
    try:
        with open(path, encoding="utf-8", newline="") as source:
            code = source.read()
    except UnicodeDecodeError:
        print("Invalid UTF-8 source", file=sys.stderr)
        return 1
    except OSError:
        print(f"Cannot read file: {path}", file=sys.stderr)
        return 1

    try:
        Interpreter().evaluate(code)
    except (ValueError, OSError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
