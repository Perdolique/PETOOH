<?php

declare(strict_types=1);

final class Interpreter
{
    private const string COMMAND = '/Kudah|kudah|Kukarek|kukarek|Ko|kO|Kud|kud/A';
    private const int TAPE_SIZE = 65_536;

    private array $commands = [];
    private array $jumps = [];
    private string $tape;
    private int $pointer = 0;
    private int $pc = 0;

    public function __construct(
        string $source,
        private readonly mixed $input = STDIN,
        private readonly mixed $output = STDOUT,
    ) {
        $openings = [];
        $offset = str_starts_with($source, "\xEF\xBB\xBF") ? 3 : 0;

        while ($offset < strlen($source)) {
            $offset += strspn($source, " \t\r\n-", $offset);
            if ($offset === strlen($source)) {
                break;
            }
            $index = count($this->commands);
            if (!preg_match(self::COMMAND, $source, $match, offset: $offset)) {
                throw new InvalidArgumentException('Invalid command at instruction ' . ($index + 1));
            }

            $command = $match[0];
            if ($command === 'Kud') {
                $openings[] = $index;
            } elseif ($command === 'kud') {
                $start = array_pop($openings);
                if ($start === null) {
                    throw new InvalidArgumentException('Unexpected kud at instruction ' . ($index + 1));
                }
                $this->jumps[$start] = $index;
                $this->jumps[$index] = $start;
            }
            $this->commands[] = $command;
            $offset += strlen($command);
        }

        if ($openings !== []) {
            throw new InvalidArgumentException('Unmatched Kud at instruction ' . (array_last($openings) + 1));
        }
        $this->tape = str_repeat("\0", self::TAPE_SIZE);
    }

    public function step(): ?string
    {
        $command = $this->commands[$this->pc] ?? null;
        if ($command === null) {
            return null;
        }

        $pointer = $this->pointer;
        switch ($command) {
            case 'Ko':
                $this->tape[$pointer] = chr((ord($this->tape[$pointer]) + 1) & 0xff);
                break;
            case 'kO':
                $this->tape[$pointer] = chr((ord($this->tape[$pointer]) - 1) & 0xff);
                break;
            case 'Kudah':
                if ($pointer === self::TAPE_SIZE - 1) {
                    throw new OutOfBoundsException('Cannot move right of the last cell');
                }
                ++$this->pointer;
                break;
            case 'kudah':
                if ($pointer === 0) {
                    throw new OutOfBoundsException('Cannot move left of the first cell');
                }
                --$this->pointer;
                break;
            case 'Kukarek':
                if (@fwrite($this->output, $this->tape[$pointer]) !== 1 || !@fflush($this->output)) {
                    throw new RuntimeException('Cannot write output');
                }
                break;
            case 'kukarek':
                $byte = $this->input === null ? '' : readBytes($this->input, 1, 'Cannot read input');
                $this->tape[$pointer] = $byte === '' ? "\0" : $byte;
                break;
            case 'Kud':
                if ($this->tape[$pointer] === "\0") {
                    $this->pc = $this->jumps[$this->pc];
                }
                break;
            case 'kud':
                if ($this->tape[$pointer] !== "\0") {
                    $this->pc = $this->jumps[$this->pc];
                }
                break;
        }
        ++$this->pc;
        return $command;
    }

    public function run(): void
    {
        while ($this->step() !== null) {
        }
    }
}

function readBytes(mixed $stream, int $length, string $failure): string
{
    $bytes = @fread($stream, $length);
    if ($bytes === false || ($bytes === '' && !feof($stream))) {
        throw new RuntimeException($failure);
    }
    return $bytes;
}

if (realpath($_SERVER['SCRIPT_FILENAME']) !== __FILE__) {
    return;
}

if ($argc !== 2 || $argv[1] === '') {
    fwrite(STDERR, "Usage: php petooh.php <file.koko>\n");
    exit(1);
}

try {
    $path = $argv[1];
    $file = is_dir($path) ? false : @fopen($path, 'rb');
    if ($file === false) {
        throw new RuntimeException("Cannot read file: $path");
    }
    $source = '';
    while (($chunk = readBytes($file, 8192, "Cannot read file: $path")) !== '') {
        $source .= $chunk;
    }
    fclose($file);
    $interpreter = new Interpreter($source, $path === 'php://stdin' ? null : STDIN);
    $interpreter->run();
} catch (InvalidArgumentException | RuntimeException $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
