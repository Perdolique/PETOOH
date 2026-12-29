<?php

declare(strict_types=1);

final class Interpreter
{
    private const string COMMAND = '/Kudah|kudah|Kukarek|Ko|kO|Kud|kud/A';

    private function parse(string $source): array
    {
        $code = preg_replace('/[^adehkKoOru]+/', '', $source);
        $commands = [];
        $openings = [];
        $jumps = [];
        $offset = 0;

        while ($offset < strlen($code)) {
            $index = count($commands);
            if (!preg_match(self::COMMAND, $code, $match, offset: $offset)) {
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
                $jumps[$start] = $index;
                $jumps[$index] = $start;
            }
            $commands[] = $command;
            $offset += strlen($command);
        }

        if ($openings !== []) {
            throw new InvalidArgumentException('Unmatched Kud at instruction ' . (array_last($openings) + 1));
        }
        return [$commands, $jumps];
    }

    public function evaluate(string $code): void
    {
        [$commands, $jumps] = $this->parse($code);
        $cells = [0];
        $pointer = 0;

        for ($pc = 0; $pc < count($commands); ++$pc) {
            switch ($commands[$pc]) {
                case 'Ko':
                    $cells[$pointer] = ($cells[$pointer] + 1) & 0xff;
                    break;
                case 'kO':
                    $cells[$pointer] = ($cells[$pointer] - 1) & 0xff;
                    break;
                case 'Kudah':
                    ++$pointer;
                    $cells[$pointer] ??= 0;
                    break;
                case 'kudah':
                    if ($pointer === 0) {
                        throw new OutOfBoundsException('Cannot move left of the first cell');
                    }
                    --$pointer;
                    break;
                case 'Kukarek':
                    echo chr($cells[$pointer]);
                    break;
                case 'Kud':
                    if ($cells[$pointer] === 0) {
                        $pc = $jumps[$pc];
                    }
                    break;
                case 'kud':
                    if ($cells[$pointer] !== 0) {
                        $pc = $jumps[$pc];
                    }
                    break;
            }
        }
    }
}

if ($argc !== 2 || $argv[1] === '') {
    fwrite(STDERR, "Usage: php petooh.php <file.koko>\n");
    exit(1);
}

$path = $argv[1];
$source = is_dir($path) ? false : @file_get_contents($path);
if ($source === false) {
    fwrite(STDERR, "Cannot read file: $path\n");
    exit(1);
}

try {
    (new Interpreter())->evaluate($source);
} catch (InvalidArgumentException | OutOfBoundsException $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
