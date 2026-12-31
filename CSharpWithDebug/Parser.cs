namespace petooh;

public static class Parser
{
    private static readonly string[] Commands =
    [
        Language.OP_INC, Language.OP_DEC, Language.OP_OUT, Language.OP_IN,
        Language.OP_INCPTR, Language.OP_DECPTR, Language.OP_JMP, Language.OP_RET
    ];

    public static string[] ToLexemes(string text)
    {
        var lexemes = new List<string>();
        var offset = text.StartsWith('\uFEFF') ? 1 : 0;
        while (offset < text.Length)
        {
            if (text[offset] is ' ' or '\t' or '\r' or '\n' or '-')
            {
                offset++;
                continue;
            }

            var command = ReadCommand(text.AsSpan(offset), offset);
            lexemes.Add(command);
            offset += command.Length;
        }

        return [.. lexemes];
    }

    private static string ReadCommand(ReadOnlySpan<char> source, int offset)
    {
        foreach (var command in Commands)
        {
            if (source.StartsWith(command, StringComparison.Ordinal))
                return command;
        }

        throw new InvalidDataException($"Invalid command at character {offset + 1}.");
    }
}
