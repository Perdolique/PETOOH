import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { after, test } from 'node:test';
import './.test/output/init.mjs';
import { lcl_petooh } from './.test/output/project/zpetooh.prog.mjs';

const cases = new Map();
const row = /^([\w-]+(?:\/[\w-]+)*) (-|[\w-]+(?:\/[\w-]+)*\.in) (ok|syntax|runtime) (-|(?:[0-9A-F]{2})+)$/;
for (const line of readFileSync('../tests/cases.txt', 'utf8').replace(/\n$/, '').split('\n')) {
    const match = row.exec(line);
    assert.ok(match, `Invalid row in cases.txt: ${line}`);
    const [, name, input, status, output] = match;
    assert.ok(!cases.has(name), `Duplicate case: ${name}`);
    cases.set(name, { input, status, output });
}

function bytes(path) {
    const data = path === '-' ? '' : readFileSync(`../tests/${path}`).toString('hex').toUpperCase();
    return new abap.types.XString().set(data);
}

let completed = 0;
let passed = 0;

for (const [name, expected] of cases) {
    test(name, async () => {
        const result = await lcl_petooh.execute({
            source: bytes(`${name}.koko`),
            input: bytes(expected.input),
        });
        const { status, output, detail } = result.get();
        const actual = { status: status.get(), output: output.get() || '-' };
        const diagnostic = detail.get();
        completed++;
        assert.deepEqual(actual, { status: expected.status, output: expected.output });
        assert.equal(diagnostic.length > 0, expected.status !== 'ok', diagnostic);
        passed++;
    });
}

after(() => {
    if (process.env.PETOOH_REPORT && completed === cases.size) {
        writeFileSync(process.env.PETOOH_REPORT, `${passed} ${cases.size}\n`);
    }
});
