using System.Text;

namespace petooh;

public class DebugRunner : IRunner
{
    public void Run(Interpreter interpreter)
    {
        var output = new StringBuilder();
        while (true)
        {
            var pc = interpreter.ProgramPointer;
            var finished = pc == interpreter.Lexemes.Count;
            var command = finished ? "nop" : interpreter.Lexemes[pc];

            Console.Clear();
            PrintStructured(interpreter.Lexemes, pc);
            Console.WriteLine($"\noutput: {output}");
            Console.WriteLine($"pc = {pc} |{command}|");
            Console.WriteLine($"mem ptr = {interpreter.MemoryPointer}");
            Console.Write("memory:");
            for (var i = 0; i < interpreter.Memory.Count; i++)
            {
                var cell = interpreter.Memory[i];
                Console.Write(i == interpreter.MemoryPointer ? $" |{cell}|" : $" {cell}");
            }

            Console.WriteLine(finished
                ? "\nProgram finished. Press any key to exit..."
                : "\nPress any key to step...");
            Console.ReadKey(intercept: true);
            if (finished)
                return;

            interpreter.Next(value => output.Append(value));
        }
    }

    private static void PrintStructured(IReadOnlyList<string> lexemes, int pc)
    {
        var depth = 0;
        var separator = "";
        for (var i = 0; i < lexemes.Count; i++)
        {
            var command = lexemes[i];
            var text = i == pc ? $"|{command}|" : command;
            if (command is Language.OP_JMP or Language.OP_RET)
            {
                depth += command == Language.OP_JMP ? 1 : -1;
                Console.WriteLine($"\n{text}");
                if (command == Language.OP_RET)
                    Console.WriteLine();

                Console.Write(new string(' ', depth * 2));
                separator = "";
            }
            else
            {
                Console.Write(separator + text);
                separator = " ";
            }
        }
        Console.WriteLine();
    }
}
