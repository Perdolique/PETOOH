import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

const suite = join(import.meta.dirname, '..', 'tests');
let completed = 0;
let passed = 0;

function readCases(path) {
    const rows = new Map();
    const pattern = /^([\w-]+(?:\/[\w-]+)*) (-|[\w-]+(?:\/[\w-]+)*\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))$/;
    for (const line of readFileSync(path, 'utf8').replace(/\n$/, '').split('\n')) {
        const match = pattern.exec(line);
        assert.ok(match, `Invalid row in ${path}: ${line}`);
        const [, name, input, expected] = match;
        assert.ok(!rows.has(name), `Duplicate case: ${name}`);
        rows.set(name, { input, expected });
    }
    return rows;
}

function run(name, input) {
    const child = spawnSync(process.execPath, ['cli.js', join(suite, name + '.koko')], {
        cwd: import.meta.dirname,
        input: input === '-' ? Buffer.alloc(0) : readFileSync(join(suite, input)),
        timeout: 10000,
    });
    assert.ifError(child.error);
    const error = child.stderr.toString().replace(/\r?\n$/, '');
    let status;
    if (child.status === 0 && child.stderr.length === 0) {
        status = 'ok';
    } else if (child.status === 1 && /^((Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+|Invalid UTF-8 source)$/.test(error)) {
        status = 'syntax';
    } else if (child.status === 1 && /^Cannot move (left of the first|right of the last) cell$/.test(error)) {
        status = 'runtime';
    } else {
        assert.fail(`${name} CLI failed (${child.signal ?? child.status}): ${error}`);
    }
    return status + ' ' + (child.stdout.toString('hex').toUpperCase() || '-');
}

const cases = readCases(join(suite, 'cases.txt'));

for (const [name, { input, expected }] of cases) {
    test(name, t => {
        const actual = run(name, input);
        completed++;
        t.diagnostic(`expected ${expected}, got ${actual}`);
        assert.equal(actual, expected);
        passed++;
    });
}

after(() => {
    if (process.env.PETOOH_REPORT && completed === cases.size) {
        writeFileSync(process.env.PETOOH_REPORT, `${passed} ${completed}\n`);
    }
});
