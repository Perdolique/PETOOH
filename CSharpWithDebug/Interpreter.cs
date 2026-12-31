namespace petooh;

public class Interpreter
{
    private readonly byte[] _memory = new byte[65_536];
    private int[] _jumps = [];

    public IReadOnlyList<byte> Memory => _memory;
    public int MemoryPointer { get; private set; }
    public int ProgramPointer { get; private set; }
    public IReadOnlyList<string> Lexemes { get; private set; } = [];

    public void Load(string code)
    {
        var lexemes = Parser.ToLexemes(code);
        _jumps = MatchLoops(lexemes);
        Lexemes = Array.AsReadOnly(lexemes);
        ProgramPointer = 0;
        MemoryPointer = 0;
        Array.Clear(_memory);
    }

    private static int[] MatchLoops(string[] lexemes)
    {
        var jumps = new int[lexemes.Length];
        var openings = new Stack<int>();

        for (var i = 0; i < lexemes.Length; i++)
        {
            if (lexemes[i] == Language.OP_JMP)
                openings.Push(i);
            else if (lexemes[i] == Language.OP_RET)
            {
                if (!openings.TryPop(out var start))
                    throw new InvalidDataException($"Unmatched kud at instruction {i + 1}.");

                jumps[start] = i;
                jumps[i] = start;
            }
        }

        if (openings.TryPeek(out var unmatched))
            throw new InvalidDataException($"Unmatched Kud at instruction {unmatched + 1}.");

        return jumps;
    }

    public bool Next(Stream input, Stream output)
    {
        if (ProgramPointer >= Lexemes.Count)
            return false;

        switch (Lexemes[ProgramPointer])
        {
            case Language.OP_INC:
                _memory[MemoryPointer]++;
                break;
            case Language.OP_DEC:
                _memory[MemoryPointer]--;
                break;
            case Language.OP_INCPTR:
                if (MemoryPointer == _memory.Length - 1)
                    throw new InvalidDataException($"Cannot move right of the last cell at instruction {ProgramPointer + 1}.");

                MemoryPointer++;
                break;
            case Language.OP_DECPTR:
                if (MemoryPointer == 0)
                    throw new InvalidDataException($"Cannot move left of the first cell at instruction {ProgramPointer + 1}.");

                MemoryPointer--;
                break;
            case Language.OP_OUT:
                output.WriteByte(_memory[MemoryPointer]);
                break;
            case Language.OP_IN:
                _memory[MemoryPointer] = (byte)Math.Max(0, input.ReadByte());
                break;
            case Language.OP_JMP when _memory[MemoryPointer] == 0:
            case Language.OP_RET when _memory[MemoryPointer] != 0:
                ProgramPointer = _jumps[ProgramPointer];
                break;
        }

        ProgramPointer++;
        return ProgramPointer < Lexemes.Count;
    }
}
