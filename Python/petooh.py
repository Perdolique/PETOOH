import re
import sys

COMMAND = re.compile(r"Kudah|kudah|Kukarek|Ko|kO|Kud|kud")


def parse(code: str) -> tuple[list[str], dict[int, int]]:
    code = re.sub(r"[^adehkKoOru]+", "", code)
    commands = []
    openings = []
    jumps = {}
    offset = 0

    while offset < len(code):
        index = len(commands)
        token = COMMAND.prefixmatch(code, offset)
        if token is None:
            raise ValueError(f"Invalid command at instruction {index + 1}")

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
        offset = token.end()

    if openings:
        raise ValueError(f"Unmatched Kud at instruction {openings[-1] + 1}")
    return commands, jumps


class Interpreter:
    MAX_MEM = 65_535

    def __init__(self, maxmem: int = MAX_MEM) -> None:
        if maxmem < 1:
            raise ValueError("At least one cell is required")
        self.cells = bytearray(maxmem)
        self.cellptr = 0

    def evaluate(self, code: str) -> None:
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
                    sys.stdout.buffer.write(bytes([value]))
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
        with open(path, encoding="ascii", errors="ignore") as source:
            code = source.read()
    except OSError:
        print(f"Cannot read file: {path}", file=sys.stderr)
        return 1

    try:
        Interpreter().evaluate(code)
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
