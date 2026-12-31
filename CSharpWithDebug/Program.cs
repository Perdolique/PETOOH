using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;
using petooh;

if (args is not ([_] or [_, "-d"] or [_, "-d", "--input", _]) || args[0] is "" or "-d" or "--input")
{
    Console.Error.WriteLine("Usage: dotnet petooh.dll <file.koko> [-d [--input <file.bin>]]");
    return 1;
}

string code;
try
{
    code = new UTF8Encoding(false, true).GetString(File.ReadAllBytes(args[0]));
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

var debug = args.Length > 1;
try
{
    var interpreter = new Interpreter();
    interpreter.Load(code);
    IRunner runner = debug
        ? new DebugRunner(args.Length == 4 ? args[3] : null, Console.Error, () => Console.ReadKey(intercept: true))
        : new NormalRunner();
    using var output = StandardIO.OpenOutput();
    runner.Run(interpreter, output);
    return 0;
}
catch (InvalidDataException error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}
catch (InvalidOperationException) when (debug && Console.IsInputRedirected)
{
    Console.Error.WriteLine("Debug mode needs an interactive terminal for the step keys.");
    return 1;
}
catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
{
    Console.Error.WriteLine("Cannot read the program input or write the output.");
    return 1;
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
