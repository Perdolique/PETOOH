import { readFile } from 'node:fs/promises';
import Petooh from './petooh.js';

if (process.argv.length !== 3) {
    console.error('Usage: node cli.js <file.koko>');
    process.exitCode = 1;
} else {
    try {
        const petooh = new Petooh();
        petooh.listen(null, await readFile(process.argv[2], 'utf8'));
        process.stdout.once('error', () => {
            console.error('Cannot write output.');
            process.exitCode = 1;
        });
        process.stdout.write(petooh.told() + '\n');
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
