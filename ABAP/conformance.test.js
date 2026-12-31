import assert from 'node:assert/strict';
import { isUtf8 } from 'node:buffer';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { after, test } from 'node:test';
import './.test/output/init.mjs';
import { lcl_petooh, lcx_petooh } from './.test/output/project/zpetooh.prog.mjs';

const counts = { conforms: 0, known: 0, partial: 0, unexpected: 0 };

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

async function execute(source) {
    try {
        const input = new abap.types.String().set(source);
        const output = (await lcl_petooh.execute({ source: input })).get();
        assert.match(output, /^[\x00-\xFF]*$/, 'Character outside the byte range');
        return 'ok ' + (Buffer.from(output, 'latin1').toString('hex').toUpperCase() || '-');
    } catch (error) {
        if (!(error instanceof lcx_petooh)) throw error;
        const detail = error.detail.get();
        if (/^(Invalid command|Unexpected kud|Unmatched Kud) at instruction \d+$/.test(detail)) {
            return 'syntax -';
        }
        if (/^Cannot move (left of the first|right of the last) cell$/.test(detail)) {
            return 'runtime -';
        }
        throw error;
    }
}

const cases = readTable('../tests/cases.txt', /^([\w-]+(?:\/[\w-]+)*) (-|[\w-]+(?:\/[\w-]+)*\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))$/);
const deviations = existsSync('deviations.txt')
    ? readTable('deviations.txt', /^([\w-]+(?:\/[\w-]+)*) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))$/)
    : new Map();

for (const name of deviations.keys()) {
    assert.ok(cases.has(name), `Unknown deviation: ${name}`);
}

for (const [name, [input, standard]] of cases) {
    const known = deviations.get(name)?.[0];
    assert.notEqual(known, standard, `Remove stale deviation: ${name}`);
    test(name, async t => {
        const source = readFileSync(`../tests/${name}.koko`);
        if (input !== '-') readFileSync(`../tests/${input}`);
        if (!isUtf8(source)) {
            assert.equal(standard, 'syntax -', 'Invalid UTF-8 must cause a syntax error');
            assert.equal(known, undefined, 'Cannot verify a deviation for invalid UTF-8');
            counts.partial++;
            t.skip('Not tested: the class receives text after SAP GUI has read the file');
            return;
        }

        const actual = await execute(source.toString('utf8'));
        const expected = known ?? standard;
        t.diagnostic(`${name}: expected ${expected}, got ${actual}`);
        const output = !standard.endsWith(' -') || !actual.endsWith(' -');
        if (output) t.diagnostic('Not tested: SAP GUI output bytes. Checked the class result.');
        if (input !== '-') t.diagnostic('Not tested: the class has no input data parameter.');

        if (actual !== expected) counts.unexpected++;
        else if (known) counts.known++;
        else if (output || input !== '-') counts.partial++;
        else counts.conforms++;
        assert.equal(actual, expected);
    });
}

after(() => {
    if (process.env.PETOOH_REPORT && Object.values(counts).reduce((a, b) => a + b) === cases.size) {
        writeFileSync(process.env.PETOOH_REPORT, `${counts.conforms} ${counts.known} ${counts.partial} ${counts.unexpected}\n`);
    }
});
