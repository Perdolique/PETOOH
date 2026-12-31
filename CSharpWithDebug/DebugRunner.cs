namespace petooh;

public class DebugRunner(string? inputPath, TextWriter display, Action waitForKey) : IRunner
{
    public void Run(Interpreter interpreter, Stream output)
    {
        using var input = inputPath is null
            ? Stream.Null
            : new FileStream(inputPath, FileMode.Open, FileAccess.Read, FileShare.Read, bufferSize: 1);

        while (true)
        {
            var pc = interpreter.ProgramPointer;
            var pointer = interpreter.MemoryPointer;
            var finished = pc == interpreter.Lexemes.Count;

            ShowWindow($"pc = {pc}", interpreter.Lexemes, pc);
            ShowWindow($"cell {pointer}, memory", interpreter.Memory, pointer);
            display.WriteLine(finished
                ? "Program finished. Press any key to exit..."
                : "Press any key to step...");
            waitForKey();
            if (finished)
                return;

            interpreter.Next(input, output);
            if (interpreter.Lexemes[pc] == Language.OP_OUT)
                display.WriteLine($"Wrote {interpreter.Memory[pointer]:X2}.");
        }
    }

    private void ShowWindow<T>(string label, IReadOnlyList<T> items, int current)
    {
        if (current == items.Count)
        {
            display.WriteLine($"{label} |end|");
            return;
        }

        var first = Math.Max(0, current - 3);
        var last = Math.Min(items.Count - 1, current + 3);
        display.Write($"{label} [{first}..{last}]:");
        for (var i = first; i <= last; i++)
            display.Write(i == current ? $" |{items[i]}|" : $" {items[i]}");
        display.WriteLine();
    }
}
