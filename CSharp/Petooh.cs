using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace Petooh;

internal sealed class Petooh(string source)
{
    private static readonly string[] Commands = ["Kudah", "kudah", "Kukarek", "kukarek", "Ko", "kO", "Kud", "kud"];
    private readonly List<(string Command, int Jump)> _program = Parse(source);
    private readonly byte[] _cells = new byte[65_536];
    private int _pointer;

    public int ProgramPointer { get; private set; }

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
        var remaining = source.AsSpan(source.StartsWith('\uFEFF') ? 1 : 0);
        var program = new List<(string Command, int Jump)>();
        var openings = new Stack<int>();

        while (!remaining.IsEmpty)
        {
            if (remaining[0] is ' ' or '\t' or '\r' or '\n' or '-')
            {
                remaining = remaining[1..];
                continue;
            }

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

    public bool Next(Stream input, Stream output)
    {
        if (ProgramPointer == _program.Count)
            return false;

        var (command, jump) = _program[ProgramPointer];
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
                output.WriteByte(_cells[_pointer]);
                break;
            case "kukarek":
                _cells[_pointer] = (byte)Math.Max(0, input.ReadByte());
                break;
            case "Kud" when _cells[_pointer] == 0:
            case "kud" when _cells[_pointer] != 0:
                ProgramPointer = jump;
                break;
        }

        ProgramPointer++;
        return ProgramPointer < _program.Count;
    }
}

internal static class StandardIO
{
    [DllImport("kernel32.dll")]
    private static extern nint GetStdHandle(int handle);

    public static Stream OpenInput() => Open(-10, 0, FileAccess.Read);
    public static Stream OpenOutput() => Open(-11, 1, FileAccess.Write);

    private sealed class MissingStream : Stream
    {
        public override bool CanRead => false;
        public override bool CanWrite => false;
        public override bool CanSeek => false;
        public override long Length => throw new NotSupportedException();
        public override long Position
        {
            get => throw new NotSupportedException();
            set => throw new NotSupportedException();
        }
        public override void Flush() { }
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override int Read(byte[] buffer, int offset, int count) => throw new IOException("Missing standard input.");
        public override void Write(byte[] buffer, int offset, int count) => throw new IOException("Missing standard output.");
    }

    internal static Stream OpenWindows(nint handle, FileAccess access) =>
        handle is 0 or -1
            ? new MissingStream()
            : new FileStream(new SafeFileHandle(handle, ownsHandle: false), access, bufferSize: 1);

    private static Stream Open(int windowsHandle, int unixDescriptor, FileAccess access)
    {
        if (OperatingSystem.IsWindows())
            return OpenWindows(GetStdHandle(windowsHandle), access);

        // Unix FileStream keeps its own file position. Console streams hide broken pipes.
        var file = new FileStream(new SafeFileHandle(unixDescriptor, ownsHandle: false), access, bufferSize: 1);
        if (!file.CanSeek)
            return file;

        file.Dispose();
        return access == FileAccess.Read ? Console.OpenStandardInput() : Console.OpenStandardOutput();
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
            source = new UTF8Encoding(false, true).GetString(File.ReadAllBytes(args[0]));
        }
        catch (DecoderFallbackException)
        {
            Console.Error.WriteLine("Invalid UTF-8 in the program file.");
            return 1;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            Console.Error.WriteLine("Cannot read the program file. Check the path and permissions.");
            return 1;
        }

        try
        {
            var interpreter = new Petooh(source);
            using var input = StandardIO.OpenInput();
            using var output = StandardIO.OpenOutput();
            while (interpreter.Next(input, output))
            {
            }
            return 0;
        }
        catch (InvalidDataException error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            Console.Error.WriteLine("Cannot read the program input or write the output.");
            return 1;
        }
    }
}
