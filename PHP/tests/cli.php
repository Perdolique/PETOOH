<?php

declare(strict_types=1);

require_once __DIR__ . '/../petooh.php';

function run(array|string $input, ?string $data = null): array
{
    $arguments = is_string($input) ? ['php://stdin'] : $input;
    if ($data !== null && !is_file($data)) {
        throw new RuntimeException("Invalid input file: $data");
    }
    $stdin = $data === null ? ['pipe', 'r'] : ['file', $data, 'rb'];
    $process = proc_open(
        [
            PHP_BINARY, '-n', '-d', 'error_reporting=-1', '-d', 'display_errors=stderr',
            '-d', 'max_execution_time=15', __DIR__ . '/../petooh.php', ...$arguments,
        ],
        [0 => $stdin, 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
        $pipes,
    );
    if (!is_resource($process)) {
        throw new RuntimeException('Cannot start the PHP interpreter');
    }

    if (isset($pipes[0])) {
        if (is_string($input) && fwrite($pipes[0], $input) !== strlen($input)) {
            throw new RuntimeException('Cannot write the test input');
        }
        fclose($pipes[0]);
    }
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
    'separators and new cells' => ["Ko-Kudah\n Kukarek kudah Kukarek", "\0\x01"],
    'source on stdin leaves no input bytes' => ['Ko kukarek Kukarek Ko kukarek Kukarek', "\0\0"],
    'byte boundaries' => ['kO Kukarek Ko Kukarek', "\xff\0"],
    'increment wraps before a loop' => [str_repeat('Ko', 256) . 'Kud Kukarek kO kud Kukarek', "\0"],
    'loop at end of input' => ["Ko Kud Kudah $letter Kukarek kudah kO kud", 'A'],
    'nested loops' => ["KoKo Kud Kudah KoKo Kud Kudah $inner kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek", 'A'],
    'skip empty and nested loops' => ["Kudkud Kud Ko Kud Ko kud Kukarek kud $letter Kukarek", 'A'],
    'missing argument' => [[], '', $usage],
    'extra argument' => [[$example, 'extra'], '', $usage],
    'missing file' => [[$missing], '', "Cannot read file: $missing\n"],
    'directory' => [[__DIR__], '', 'Cannot read file: ' . __DIR__ . "\n"],
    'unreadable source' => [['php://output'], '', "Cannot read file: php://output\n"],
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

$loop = new Interpreter('Ko Kudkud');
foreach (['Ko', 'Kud', 'kud', 'kud', 'kud'] as $command) {
    if ($loop->step() !== $command) {
        throw new RuntimeException('An empty loop must keep testing the non-zero cell');
    }
}

$suite = __DIR__ . '/../../tests';
$ioTests = [
    'syntax before input' => [
        'kukarek Kukarek Kud', fopen("$suite/io/k.in", 'rb'), fopen('php://memory', 'w+b'),
        'Unmatched Kud at instruction 3', '',
    ],
    'read failure after output' => [
        'Kukarek kukarek Kukarek', fopen('php://output', 'wb'), fopen('php://memory', 'w+b'),
        'Cannot read input', "\0",
    ],
    'write failure before input' => [
        'Kukarek kukarek', fopen("$suite/io/k.in", 'rb'), fopen("$suite/source/empty.koko", 'rb'),
        'Cannot write output', '',
    ],
];
foreach ($ioTests as $name => [$source, $input, $output, $message, $bytes]) {
    try {
        (new Interpreter($source, $input, $output))->run();
        throw new RuntimeException("$name: missing error");
    } catch (InvalidArgumentException | RuntimeException $error) {
        if ($error->getMessage() !== $message || ftell($input) !== 0 || stream_get_contents($output, offset: 0) !== $bytes) {
            throw new RuntimeException("$name: unexpected error or I/O", previous: $error);
        }
    } finally {
        fclose($input);
        fclose($output);
    }
}

$result = '((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))';
$cases = file("$suite/cases.txt", FILE_IGNORE_NEW_LINES);
if (!$cases) {
    throw new RuntimeException('Missing or empty PETOOH test suite');
}
$seen = [];
$passed = 0;
foreach ($cases as $row) {
    if (!preg_match("~^([\\w-]+(?:/[\\w-]+)*) (-|[\\w-]+(?:/[\\w-]+)*\\.in) $result$~", $row, $fields)) {
        throw new RuntimeException("Invalid case: $row");
    }
    [, $name, $input, $expected] = $fields;
    if (isset($seen[$name])) {
        throw new RuntimeException("Duplicate case: $name");
    }
    $seen[$name] = true;

    $data = $input === '-' ? null : "$suite/$input";
    [$exit, $stdout, $stderr] = run(["$suite/$name.koko"], $data);
    $status = match (true) {
        $exit === 0 && $stderr === '' => 'ok',
        $exit === 1 && preg_match('/^Cannot move (?:left of the first|right of the last) cell\n\z/', $stderr) => 'runtime',
        $exit === 1 && preg_match('/^(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+\n\z/', $stderr) => 'syntax',
        default => throw new RuntimeException("$name: CLI failed ($exit): $stderr"),
    };
    $actual = $status . ' ' . ($stdout === '' ? '-' : strtoupper(bin2hex($stdout)));
    echo "$name: expected $expected, got $actual\n";
    if ($actual === $expected) {
        ++$passed;
    } else {
        ++$failures;
    }
}

$report = getenv('PETOOH_REPORT');
$counts = "$passed " . count($cases) . "\n";
if ($report !== false && file_put_contents($report, $counts) !== strlen($counts)) {
    throw new RuntimeException("Cannot write $report");
}
printf("%d tests, %d failures\n", count($tests) + count($ioTests) + 1 + count($cases), $failures);
exit($failures === 0 ? 0 : 1);
