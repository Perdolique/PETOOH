import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { closeSync, mkdtempDisposableSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import Petooh, { Machine } from './petooh.js';

function run(source) {
    const rooster = new Petooh();
    rooster.listen(null, source);
    return rooster.told();
}

test('commands can span chunks but cannot contain separators', () => {
    const rooster = new Petooh();
    for (const chunk of '\uFEFFKudah-kukarek kudah Kudah Kukarek') rooster.listen(null, chunk);
    assert.deepEqual(rooster.told(Uint8Array.of(0xff)), Uint8Array.of(0xff));
    assert.throws(() => run('Kud-ah'), SyntaxError);
});

test('reports separate command ranges in the original source for the debugger', () => {
    const ranges = [];
    const machine = new Machine('\uFEFFKoKo-\r\nKudah Kudkud', (from, to) => ranges.push([from, to]));
    assert.deepEqual(ranges, [[1, 3], [3, 5], [8, 13], [14, 17], [17, 20]]);
    assert.deepEqual(machine.commands, ['Ko', 'Ko', 'Kudah', 'Kud', 'kud']);
    assert.equal(machine.jumps.get(3), 4);
});

test('locates invalid text and the unmatched call, even inside a skipped loop', () => {
    for (const [source, offset] of [['Ko  K', 4], ['Ko-kud', 3], ['Kud Kud Ko', 4], ['Kud ? kud', 4]]) {
        assert.throws(() => new Machine(source), { name: 'SyntaxError', offset });
    }
});

test('executes a loop closed at the end of input', () => {
    const source = 'Ko Kud Kudah ' + 'Ko'.repeat(65) + ' Kukarek kudah kO kud';
    assert.deepEqual(run(source), Uint8Array.of(65));
});

test('repeats the inner loop on each outer iteration', () => {
    const program = 'KoKo Kud Kudah KoKo Kud Kudah ' + 'Ko'.repeat(16)
        + ' kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek';
    assert.deepEqual(run(program), Uint8Array.of(65));
});

test('skips empty and nested loops on zero', () => {
    assert.deepEqual(run('Kudkud Kud Ko Kud Kukarek kO kud Kukarek kud Kukarek'), Uint8Array.of(0));
});

test('a non-zero empty loop checks its closing call again on every step', () => {
    const machine = new Machine('Ko Kudkud Kukarek');
    for (const pc of [1, 2, 2, 2]) {
        machine.step();
        assert.equal(machine.pc, pc);
    }
});

test('wraps bytes in both directions and starts new cells at zero', () => {
    assert.deepEqual(run('kO Kukarek Ko Kukarek Kudah Kukarek'), Uint8Array.of(0xff, 0, 0));
    assert.deepEqual(run('Ko'.repeat(321) + 'Kukarek'), Uint8Array.of(65));
});

test('told consumes the source and starts each run with fresh cells, pointer, input and output', () => {
    const petooh = new Petooh();
    for (let i = 0; i < 2; i++) {
        petooh.listen(null, 'Ko Kukarek');
        assert.deepEqual(petooh.told(), Uint8Array.of(1));
    }
    assert.deepEqual(petooh.told(), new Uint8Array());
    petooh.listen(null, 'Kudah Ko');
    assert.deepEqual(petooh.told(), new Uint8Array());
    petooh.listen(null, 'Kukarek');
    assert.deepEqual(petooh.told(), Uint8Array.of(0));
    petooh.listen(null, 'kudah');
    assert.throws(() => petooh.told(), { name: 'RangeError', output: new Uint8Array() });
    petooh.listen(null, 'kukarek Kukarek');
    assert.deepEqual(petooh.told(), Uint8Array.of(0));
    for (const [first, second] of [[75, 65], [68, 70]]) {
        petooh.listen(null, 'kukarek Kukarek '.repeat(3));
        assert.deepEqual(petooh.told(Uint8Array.of(first, second)), Uint8Array.of(first, second, 0));
    }
});

test('syntax and run-time errors release the program and expose only its own bytes', () => {
    const petooh = new Petooh();
    petooh.listen(null, 'kukarek Kukarek Kud');
    const input = new Proxy(Uint8Array.of(75), {
        get() { assert.fail('Read input before checking the whole program'); },
    });
    assert.throws(() => petooh.told(input), { name: 'SyntaxError', output: new Uint8Array() });
    petooh.listen(null, 'Kukarek');
    assert.deepEqual(petooh.told(), Uint8Array.of(0));
    petooh.listen(null, 'Ko Kukarek kudah');
    assert.throws(() => petooh.told(), { name: 'RangeError', output: Uint8Array.of(1) });
    petooh.listen(null, 'Kukarek');
    assert.deepEqual(petooh.told(), Uint8Array.of(0));
});

test('propagates the original source error and discards incomplete chunks', () => {
    const error = new Error('Cannot read input');
    const petooh = new Petooh();
    petooh.listen(null, 'Ko');
    assert.throws(() => petooh.listen(error), actual => actual === error);
    petooh.listen(null, 'Kukarek');
    assert.deepEqual(petooh.told(), Uint8Array.of(0));
});

test('rejects unmatched loops, partial commands and moves before cell zero', () => {
    for (const source of ['KudKo', 'kud', 'KoKuka']) {
        assert.throws(() => run(source), SyntaxError, source);
    }
    assert.throws(() => run('kudah'), RangeError);
});

function cli(args, options = {}) {
    return spawnSync(process.execPath, ['cli.js', ...args], {
        cwd: import.meta.dirname,
        timeout: 5000,
        ...options,
    });
}

function checkExample(path, expected, input) {
    const result = cli([path], { input });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr.toString());
    assert.deepEqual(result.stdout, Buffer.from(expected));
    assert.equal(result.stderr.length, 0);
}

for (const [path, expected, input] of [
    ['../test.koko', 'PETOOH'],
    ['../examples/hello-world.koko', 'Hello, World!'],
    ['../examples/numbers.koko', '0123456789'],
    ['../examples/alphabet.koko', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    ['../examples/multiplication.koko', '6'],
    ['../examples/nested-loops.koko', '(o)(o)(o)\n(o)(o)(o)\n'],
    ['../Haskell/test/echo.koko', 'A', 'A'],
]) {
    test(`CLI runs ${path}`, () => checkExample(path, expected, input));
}

test('CLI draws the rooster at the top of the README', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    const portrait = readme.match(/^# [^\n]+\n+```text\n(.*?)\n```$/ms);
    assert.ok(portrait, 'Missing rooster in README.md');
    checkExample('../examples/rooster.koko', portrait[1]);
});

test('CLI keeps output on a failed read and stops before the next crow', () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'petooh-'));
    const file = join(dir.path, 'chick.koko');
    writeFileSync(file, 'Kukarek kukarek Kukarek');
    const unreadable = openSync(join(dir.path, 'feed'), 'w');
    try {
        const result = cli([file], { stdio: [unreadable, 'pipe', 'pipe'] });
        assert.ifError(result.error);
        assert.equal(result.status, 1);
        assert.deepEqual(result.stdout, Buffer.of(0));
        assert.match(result.stderr.toString(), /Cannot read input/);
    } finally {
        closeSync(unreadable);
    }
});

test('CLI reports a closed output pipe before waiting for more input', async () => {
    const child = spawn(process.execPath, ['cli.js', '../tests/io/repeat.koko'], {
        cwd: import.meta.dirname,
        timeout: 5000,
    });
    let error = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { error += chunk; });
    const done = once(child, 'close');
    child.stdout.destroy();
    await once(child.stdout, 'close');
    child.stdin.write(Buffer.of(75));
    const [status] = await done;
    assert.equal(status, 1);
    assert.match(error, /Cannot write output/);
});

test('CLI reports usage, file and program errors without partial output', () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'petooh-'));
    const file = join(dir.path, 'invalid.koko');
    writeFileSync(file, 'Ko Kukarek Kud');
    for (const [result, message] of [
        [cli([]), /Usage/],
        [cli(['../test.koko', 'extra']), /Usage/],
        [cli([join(dir.path, 'missing.koko')]), /missing\.koko/],
        [cli([file]), /Kud/],
    ]) {
        assert.ifError(result.error);
        assert.equal(result.status, 1);
        assert.equal(result.stdout.length, 0);
        assert.match(result.stderr.toString(), message);
        assert.doesNotMatch(result.stderr.toString(), /\n\s+at /);
    }
});
