<?php

declare(strict_types=1);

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

$suite = __DIR__ . '/../../tests';
$deviations = __DIR__ . '/../deviations.txt';
$result = '((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))';
$known = [];
if (file_exists($deviations)) {
    $rows = file($deviations, FILE_IGNORE_NEW_LINES);
    if ($rows === false) {
        throw new RuntimeException("Cannot read $deviations");
    }
    foreach ($rows as $row) {
        if (!preg_match("~^([\\w-]+(?:/[\\w-]+)*) $result$~", $row, $fields) || isset($known[$fields[1]])) {
            throw new RuntimeException("Invalid or duplicate deviation: $row");
        }
        $known[$fields[1]] = $fields[2];
    }
}

$cases = file("$suite/cases.txt", FILE_IGNORE_NEW_LINES);
if (!$cases) {
    throw new RuntimeException('Missing or empty PETOOH test suite');
}
$seen = [];
$conforms = $differences = $unexpected = 0;
foreach ($cases as $row) {
    if (!preg_match("~^([\\w-]+(?:/[\\w-]+)*) (-|[\\w-]+(?:/[\\w-]+)*\\.in) $result$~", $row, $fields)) {
        throw new RuntimeException("Invalid case: $row");
    }
    [, $name, $input, $standard] = $fields;
    if (isset($seen[$name])) {
        throw new RuntimeException("Duplicate case: $name");
    }
    $seen[$name] = true;
    if (($known[$name] ?? null) === $standard) {
        throw new RuntimeException("Remove stale deviation: $name");
    }
    $expected = $known[$name] ?? $standard;
    unset($known[$name]);

    $data = $input === '-' ? null : "$suite/$input";
    [$exit, $stdout, $stderr] = run(["$suite/$name.koko"], $data);
    $status = match (true) {
        $exit === 0 && $stderr === '' => 'ok',
        $exit === 1 && $stderr === "Cannot move left of the first cell\n" => 'runtime',
        $exit === 1 && preg_match('/^(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+\n\z/', $stderr) => 'syntax',
        default => throw new RuntimeException("$name: CLI failed ($exit): $stderr"),
    };
    $actual = $status . ' ' . ($stdout === '' ? '-' : strtoupper(bin2hex($stdout)));
    echo "$name: expected $expected, got $actual\n";
    if ($actual !== $expected) {
        ++$unexpected;
    } elseif ($actual === $standard) {
        ++$conforms;
    } else {
        ++$differences;
    }
}

if ($known) {
    throw new RuntimeException('Unknown deviations: ' . implode(', ', array_keys($known)));
}
$report = getenv('PETOOH_REPORT');
if ($report !== false && file_put_contents($report, "$conforms $differences 0 $unexpected\n") === false) {
    throw new RuntimeException("Cannot write $report");
}
$failures += $unexpected;
printf("%d tests, %d failures\n", count($tests) + count($cases), $failures);
exit($failures === 0 ? 0 : 1);
