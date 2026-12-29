import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import Petooh from './petooh.js';

function run(...chunks) {
    const petooh = new Petooh();
    for (const chunk of chunks) petooh.listen(null, chunk);
    return petooh.told();
}

test('accepts commands split across input chunks and ignores separators', () => {
    const program = 'Kud-ah ' + 'Ko'.repeat(65) + ' kudah Kudah Kukarek';
    assert.equal(run(...program), 'A');
});

test('executes a loop closed at the end of input', () => {
    assert.equal(run('Ko Kud Kudah ', 'Ko'.repeat(65), ' Kukarek kudah kO kud'), 'A');
});

test('repeats the inner loop on each outer iteration', () => {
    const program = 'KoKo Kud Kudah KoKo Kud Kudah ' + 'Ko'.repeat(16)
        + ' kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek';
    assert.equal(run(program), 'A');
});

test('skips empty and nested loops on zero', () => {
    assert.equal(run('Kudkud Kud Ko Kud Kukarek kO kud Kukarek kud Kukarek'), '\0');
});

test('wraps bytes in both directions and starts new cells at zero', () => {
    assert.equal(run('kO Kukarek Ko Kukarek Kudah Kukarek'), '\xff\0\0');
    assert.equal(run('Ko'.repeat(321), 'Kukarek'), 'A');
});

test('keeps state and output until explicitly reset', () => {
    const petooh = new Petooh();
    petooh.listen(null, 'Ko Kukarek');
    assert.equal(petooh.told(), '\x01');
    assert.equal(petooh.told(), '\x01');
    petooh.listen(null, 'Ko Kukarek');
    assert.equal(petooh.told(), '\x01\x02');
    petooh.cleanBrain();
    petooh.listen(null, 'Kukarek');
    assert.equal(petooh.told(), '\0');
});

test('cleanBrain resets state after each result, including errors', () => {
    const petooh = new Petooh({ cleanBrain: true });
    petooh.listen(null, 'Ko Kukarek');
    assert.equal(petooh.told(), '\x01');
    petooh.listen(null, 'Kud');
    assert.throws(() => petooh.told(), SyntaxError);
    petooh.listen(null, 'Ko Kukarek kudah');
    assert.throws(() => petooh.told(), RangeError);
    petooh.listen(null, 'Kukarek');
    assert.equal(petooh.told(), '\0');
});

test('propagates the original input error', () => {
    const error = new Error('Cannot read input');
    assert.throws(() => new Petooh().listen(error), actual => actual === error);
});

test('rejects unmatched loops, partial commands and moves before cell zero', () => {
    for (const source of ['KudKo', 'kud', 'KoKuka']) {
        assert.throws(() => run(source), SyntaxError, source);
    }
    assert.throws(() => run('kudah'), RangeError);
});

function cli(...args) {
    return spawnSync(process.execPath, ['cli.js', ...args], {
        cwd: import.meta.dirname,
        encoding: 'utf8',
        timeout: 5000,
    });
}

function checkExample(path, expected) {
    const result = cli(path);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, expected + '\n');
    assert.equal(result.stderr, '');
}

for (const [path, expected] of [
    ['../test.koko', 'PETOOH'],
    ['../examples/hello-world.koko', 'Hello, World!'],
    ['../examples/numbers.koko', '0123456789'],
    ['../examples/alphabet.koko', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    ['../examples/multiplication.koko', '6'],
    ['../examples/nested-loops.koko', '(o)(o)(o)\n(o)(o)(o)\n'],
]) {
    test(`CLI runs ${path}`, () => checkExample(path, expected));
}

test('CLI draws the rooster at the top of the README', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    const portrait = readme.match(/^# [^\n]+\n+```text\n(.*?)\n```$/ms);
    assert.ok(portrait, 'Missing rooster in README.md');
    checkExample('../examples/rooster.koko', portrait[1]);
});

test('CLI reports a closed output pipe', async () => {
    const child = spawn(process.execPath, ['cli.js', '../test.koko'], {
        cwd: import.meta.dirname,
        timeout: 5000,
    });
    child.stdout.destroy();
    let error = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { error += chunk; });
    const [status] = await once(child, 'close');
    assert.equal(status, 1);
    assert.match(error, /Cannot write output/);
});

test('CLI reports usage, file and program errors without partial output', () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'petooh-'));
    const file = join(dir.path, 'invalid.koko');
    writeFileSync(file, 'Ko Kukarek Kud');
    for (const [result, message] of [
        [cli(), /Usage/],
        [cli('../test.koko', 'extra'), /Usage/],
        [cli(join(dir.path, 'missing.koko')), /missing\.koko/],
        [cli(file), /Kud/],
    ]) {
        assert.equal(result.status, 1);
        assert.equal(result.stdout, '');
        assert.match(result.stderr, message);
        assert.doesNotMatch(result.stderr, /\n\s+at /);
    }
});
