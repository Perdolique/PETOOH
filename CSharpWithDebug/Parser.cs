namespace petooh;

public static class Parser
{
    private static readonly string[] Commands =
    [
        Language.OP_INC, Language.OP_DEC, Language.OP_OUT, Language.OP_INCPTR,
        Language.OP_DECPTR, Language.OP_JMP, Language.OP_RET
    ];

    private static readonly string Alphabet = string.Concat(Commands);

    public static string[] ToLexemes(string text)
    {
        var lexemes = new List<string>();
        Span<char> buffer = stackalloc char[Language.OP_OUT.Length];
        var length = 0;

        for (var i = 0; i < text.Length; i++)
        {
            if (!Alphabet.Contains(text[i]))
                continue;

            buffer[length++] = text[i];
            foreach (var command in Commands)
            {
                if (!buffer[..length].SequenceEqual(command))
                    continue;

                if (command is Language.OP_JMP or Language.OP_RET && text.AsSpan(i + 1) is ['a', ..])
                    break;

                lexemes.Add(command);
                length = 0;
                break;
            }

            if (length == buffer.Length)
                throw new InvalidDataException($"Invalid command ending at character {i + 1}.");
        }

        if (length != 0)
            throw new InvalidDataException("Incomplete command at the end of the program.");

        return [.. lexemes];
    }
}
