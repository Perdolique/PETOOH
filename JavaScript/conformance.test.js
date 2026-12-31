import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

const suite = join(import.meta.dirname, '..', 'tests');
const differences = join(import.meta.dirname, 'deviations.txt');
const counts = { conforms: 0, known: 0, unexpected: 0 };

function readTable(path, pattern) {
    const rows = new Map();
    for (const line of readFileSync(path, 'utf8').replace(/\n$/, '').split('\n')) {
        const match = pattern.exec(line);
        assert.ok(match, `Invalid row in ${path}: ${line}`);
        const [, name, ...fields] = match;
        assert.ok(!rows.has(name), `Duplicate case: ${name}`);
        rows.set(name, fields);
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
    const error = child.stderr.toString().trim();
    let status;
    if (child.status === 0 && !error) {
        status = 'ok';
    } else if (child.status === 1 && /^(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+$/.test(error)) {
        status = 'syntax';
    } else if (child.status === 1 && error === 'Cannot move left of the first cell') {
        status = 'runtime';
    } else {
        assert.fail(`${name} CLI failed (${child.signal ?? child.status}): ${error}`);
    }
    return status + ' ' + (child.stdout.toString('hex').toUpperCase() || '-');
}

const cases = readTable(join(suite, 'cases.txt'), /^([\w-]+(?:\/[\w-]+)*) (-|[\w-]+(?:\/[\w-]+)*\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))$/);
const deviations = existsSync(differences)
    ? readTable(differences, /^([\w-]+(?:\/[\w-]+)*) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))$/)
    : new Map();

for (const name of deviations.keys()) {
    assert.ok(cases.has(name), `Unknown deviation: ${name}`);
}

for (const [name, [input, standard]] of cases) {
    const known = deviations.get(name)?.[0];
    assert.notEqual(known, standard, `Remove stale deviation: ${name}`);
    test(name, t => {
        const actual = run(name, input);
        const expected = known ?? standard;
        t.diagnostic(`expected ${expected}, got ${actual}` + (known ? ` (standard ${standard})` : ''));
        if (actual !== expected) counts.unexpected++;
        else if (known) counts.known++;
        else counts.conforms++;
        assert.equal(actual, expected);
    });
}

after(() => {
    if (process.env.PETOOH_REPORT && Object.values(counts).reduce((a, b) => a + b) === cases.size) {
        writeFileSync(process.env.PETOOH_REPORT, `${counts.conforms} ${counts.known} 0 ${counts.unexpected}\n`);
    }
});
