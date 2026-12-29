import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const report = readFileSync('petooh.abap', 'utf8');
const [classes, gui] = report.split(/^START-OF-SELECTION\./im);
if (gui === undefined) {
    throw new Error('Expected START-OF-SELECTION in petooh.abap.');
}

mkdirSync('.test/src', { recursive: true });
writeFileSync('.test/src/zpetooh.prog.abap', classes);
