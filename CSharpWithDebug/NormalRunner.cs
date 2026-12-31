using petooh;

public class NormalRunner : IRunner
{
    public void Run(Interpreter interpreter, Stream output)
    {
        using var input = StandardIO.OpenInput();
        while (interpreter.Next(input, output))
        {
        }
    }
}
