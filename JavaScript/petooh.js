function parse(source) {
    const token = /([ \t\r\n-]+)|Kudah|kudah|Kukarek|kukarek|Ko|kO|Kud|kud/y;
    const commands = [];
    const openings = [];
    const jumps = new Map();

    token.lastIndex = source.startsWith('\uFEFF') ? 1 : 0;
    while (token.lastIndex < source.length) {
        const index = commands.length;
        const match = token.exec(source);
        if (!match) throw new SyntaxError(`Invalid command at instruction ${index + 1}`);
        const [command, gap] = match;
        if (gap) continue;

        if (command === 'Kud') {
            openings.push(index);
        } else if (command === 'kud') {
            const start = openings.pop();
            if (start === undefined) throw new SyntaxError(`Unexpected kud at instruction ${index + 1}`);
            jumps.set(start, index);
            jumps.set(index, start);
        }
        commands.push(command);
    }

    if (openings.length) {
        throw new SyntaxError(`Unmatched Kud at instruction ${openings.at(-1) + 1}`);
    }
    return { commands, jumps };
}

export class Machine {
    constructor(source) {
        const { commands, jumps } = parse(source);
        this.commands = commands;
        this.jumps = jumps;
        this.cells = new Uint8Array(65_536);
        this.pointer = 0;
        this.pc = 0;
    }

    run(readByte, writeByte) {
        while (this.pc < this.commands.length) this.step(readByte, writeByte);
    }

    step(readByte, writeByte) {
        const { cells, pointer } = this;
        switch (this.commands[this.pc]) {
            case 'Ko':
                cells[pointer]++;
                break;
            case 'kO':
                cells[pointer]--;
                break;
            case 'Kudah':
                if (pointer + 1 === cells.length) throw new RangeError('Cannot move right of the last cell');
                this.pointer++;
                break;
            case 'kudah':
                if (pointer === 0) throw new RangeError('Cannot move left of the first cell');
                this.pointer--;
                break;
            case 'Kukarek':
                writeByte(cells[pointer]);
                break;
            case 'kukarek':
                cells[pointer] = readByte();
                break;
            case 'Kud':
                if (cells[pointer] === 0) this.pc = this.jumps.get(this.pc);
                break;
            case 'kud':
                if (cells[pointer] !== 0) this.pc = this.jumps.get(this.pc);
                break;
        }
        this.pc++;
    }
}

export default class Petooh {
    #source = '';

    listen(error, chunk) {
        if (error) {
            this.#source = '';
            throw error;
        }
        this.#source += chunk;
    }

    told(input = new Uint8Array()) {
        const source = this.#source;
        this.#source = '';
        const output = [];
        let offset = 0;
        try {
            new Machine(source).run(() => input[offset++] ?? 0, byte => output.push(byte));
        } catch (error) {
            error.output = Uint8Array.from(output);
            throw error;
        }
        return Uint8Array.from(output);
    }
}
