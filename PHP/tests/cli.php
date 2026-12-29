<?php

declare(strict_types=1);

function run(array|string $input): array
{
    $arguments = is_string($input) ? ['php://stdin'] : $input;
    $process = proc_open(
        [
            PHP_BINARY, '-n', '-d', 'error_reporting=-1', '-d', 'display_errors=stderr',
            __DIR__ . '/../petooh.php', ...$arguments,
        ],
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
        $pipes,
    );
    if (!is_resource($process)) {
        throw new RuntimeException('Cannot start the PHP interpreter');
    }

    if (is_string($input)) {
        fwrite($pipes[0], $input);
    }
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    return [proc_close($process), $stdout, $stderr];
}

$example = __DIR__ . '/../../test.koko';
$missing = __DIR__ . '/missing.koko';
$letter = str_repeat('Ko', 65);
$inner = str_repeat('Ko', 16);
$usage = "Usage: php petooh.php <file.koko>\n";
$tests = [
    'repository example' => [[$example], 'PETOOH'],
    'empty program' => ['', ''],
    'separators and new cells' => ["Ko Kud-ah\n Kukarek kudah Kukarek", "\0\x01"],
    'byte boundaries' => ['kO Kukarek Ko Kukarek', "\xff\0"],
    'increment wraps before a loop' => [str_repeat('Ko', 256) . 'Kud Kukarek kO kud Kukarek', "\0"],
    'loop at end of input' => ["Ko Kud Kudah $letter Kukarek kudah kO kud", 'A'],
    'nested loops' => ["KoKo Kud Kudah KoKo Kud Kudah $inner kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek", 'A'],
    'skip empty and nested loops' => ["Kudkud Kud Ko Kud Ko kud Kukarek kud $letter Kukarek", 'A'],
    'missing argument' => [[], '', $usage],
    'extra argument' => [[$example, 'extra'], '', $usage],
    'missing file' => [[$missing], '', "Cannot read file: $missing\n"],
    'directory' => [[__DIR__], '', 'Cannot read file: ' . __DIR__ . "\n"],
    'unmatched start before output' => ['Kukarek KudKo', '', "Unmatched Kud at instruction 2\n"],
    'unexpected end' => ['kud', '', "Unexpected kud at instruction 1\n"],
    'incomplete command' => ['KoKuka', '', "Invalid command at instruction 2\n"],
    'move left of the first cell' => ['kudah', '', "Cannot move left of the first cell\n"],
];

$failures = 0;
foreach ($tests as $name => $case) {
    [$input, $output] = $case;
    $error = $case[2] ?? '';
    $actual = run($input);
    $expected = [$error === '' ? 0 : 1, $output, $error];
    if ($actual !== $expected) {
        ++$failures;
        fwrite(STDERR, "$name failed\nExpected: " . var_export($expected, true)
            . "\nActual: " . var_export($actual, true) . "\n");
    }
}

printf("%d tests, %d failures\n", count($tests), $failures);
exit($failures === 0 ? 0 : 1);
