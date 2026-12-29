using petooh;

if (args is not ([_] or [_, "-d"]) || args[0] == "-d")
{
    Console.Error.WriteLine("Usage: dotnet petooh.dll <file.koko> [-d]");
    return 1;
}

var debug = args.Length == 2;
if (debug && (Console.IsInputRedirected || Console.IsOutputRedirected))
{
    Console.Error.WriteLine("Debug mode requires an interactive terminal. Run without -d to redirect input or output.");
    return 1;
}

string code;
try
{
    code = File.ReadAllText(args[0]);
}
catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
{
    Console.Error.WriteLine("Cannot read the program file. Check the path and permissions.");
    return 1;
}

try
{
    var interpreter = new Interpreter();
    interpreter.Load(code);
    IRunner runner = debug ? new DebugRunner() : new NormalRunner();
    runner.Run(interpreter);
    return 0;
}
catch (InvalidDataException error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}
