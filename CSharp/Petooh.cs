using System.Text;
using System.Text.RegularExpressions;

namespace Petooh;

internal sealed partial class Petooh
{
    private static readonly string[] Commands = ["Kudah", "kudah", "Kukarek", "Ko", "kO", "Kud", "kud"];
    private readonly byte[] _cells = new byte[32_768];
    private readonly StringBuilder _output = new();
    private int _pointer;

    public string Told => _output.ToString();

    [GeneratedRegex("[^adehkKoOru]+")]
    private static partial Regex Separators { get; }

    private static string ReadCommand(ReadOnlySpan<char> source, int index)
    {
        foreach (var command in Commands)
        {
            if (source.StartsWith(command, StringComparison.Ordinal))
                return command;
        }

        throw new InvalidDataException($"Invalid command at instruction {index + 1}.");
    }

    private static List<(string Command, int Jump)> Parse(string source)
    {
        var remaining = Separators.Replace(source, "").AsSpan();
        var program = new List<(string Command, int Jump)>();
        var openings = new Stack<int>();

        while (!remaining.IsEmpty)
        {
            var index = program.Count;
            var command = ReadCommand(remaining, index);
            remaining = remaining[command.Length..];
            var jump = 0;
            if (command == "Kud")
            {
                openings.Push(index);
            }
            else if (command == "kud")
            {
                if (!openings.TryPop(out jump))
                    throw new InvalidDataException($"Unexpected kud at instruction {index + 1}.");

                program[jump] = ("Kud", index);
            }

            program.Add((command, jump));
        }

        if (openings.TryPeek(out var start))
            throw new InvalidDataException($"Unmatched Kud at instruction {start + 1}.");

        return program;
    }

    public void Listen(string source)
    {
        var program = Parse(source);
        for (var pc = 0; pc < program.Count; pc++)
        {
            var (command, jump) = program[pc];
            switch (command)
            {
                case "Ko":
                    _cells[_pointer]++;
                    break;
                case "kO":
                    _cells[_pointer]--;
                    break;
                case "Kudah":
                    if (_pointer == _cells.Length - 1)
                        throw new InvalidDataException("Cannot move right of the last cell.");
                    _pointer++;
                    break;
                case "kudah":
                    if (_pointer == 0)
                        throw new InvalidDataException("Cannot move left of the first cell.");
                    _pointer--;
                    break;
                case "Kukarek":
                    _output.Append((char)_cells[_pointer]);
                    break;
                case "Kud" when _cells[_pointer] == 0:
                case "kud" when _cells[_pointer] != 0:
                    pc = jump;
                    break;
            }
        }
    }
}

internal static class Program
{
    private static int Main(string[] args)
    {
        if (args.Length != 1 || args[0].Length == 0)
        {
            Console.Error.WriteLine("Usage: dotnet Petooh.dll <file.koko>");
            return 1;
        }

        string source;
        try
        {
            source = File.ReadAllText(args[0]);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            Console.Error.WriteLine("Cannot read the program file. Check the path and permissions.");
            return 1;
        }

        try
        {
            var pet = new Petooh();
            pet.Listen(source);
            Console.Write(pet.Told);
            return 0;
        }
        catch (InvalidDataException error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}
