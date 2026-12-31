import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const report = readFileSync('petooh.abap', 'utf8');
const [classes, gui] = report.split(/^CLASS lcl_gui_files DEFINITION\b/im);
if (!gui || !/^START-OF-SELECTION\./im.test(gui)) {
    throw new Error('Expected the SAP GUI class and report in petooh.abap.');
}

mkdirSync('.test/src', { recursive: true });
writeFileSync('.test/src/zpetooh.prog.abap', classes);
