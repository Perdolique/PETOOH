import { isUtf8 } from 'node:buffer';
import { readFileSync, readSync, writeSync } from 'node:fs';
import { Machine } from './petooh.js';

const byte = new Uint8Array(1);

function readByte() {
    try {
        return readSync(0, byte) === 0 ? 0 : byte[0];
    } catch (cause) {
        throw new Error('Cannot read input.', { cause });
    }
}

function writeByte(value) {
    byte[0] = value;
    try {
        if (writeSync(1, byte) === 1) return;
    } catch (cause) {
        throw new Error('Cannot write output.', { cause });
    }
    throw new Error('Cannot write output.');
}

if (process.argv.length !== 3) {
    console.error('Usage: node cli.js <file.koko>');
    process.exitCode = 1;
} else {
    try {
        const source = readFileSync(process.argv[2]);
        if (!isUtf8(source)) throw new SyntaxError('Invalid UTF-8 source');
        new Machine(source.toString()).run(readByte, writeByte);
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
