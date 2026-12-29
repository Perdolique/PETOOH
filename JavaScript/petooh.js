function parse(source) {
    const code = source.replaceAll(/[^adehkKoOru]/g, '');
    const token = /Kudah|kudah|Kukarek|Ko|kO|Kud|kud/y;
    const commands = [];
    const openings = [];
    const jumps = new Map();

    while (token.lastIndex < code.length) {
        const index = commands.length;
        const match = token.exec(code);
        if (!match) throw new SyntaxError(`Invalid command at instruction ${index + 1}`);

        const [command] = match;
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

export default class Petooh {
    #resetAfterRead;
    #source;
    #cells;
    #pointer;
    #result;

    constructor({ cleanBrain = false } = {}) {
        this.#resetAfterRead = cleanBrain;
        this.cleanBrain();
    }

    cleanBrain() {
        this.#source = '';
        this.#cells = [0];
        this.#pointer = 0;
        this.#result = '';
    }

    listen(error, sound) {
        if (error) throw error;
        this.#source += sound;
    }

    told() {
        try {
            const { commands, jumps } = parse(this.#source);
            this.#execute(commands, jumps);
            return this.#result;
        } finally {
            this.#source = '';
            if (this.#resetAfterRead) this.cleanBrain();
        }
    }

    #execute(commands, jumps) {
        const cells = this.#cells;
        for (let pc = 0; pc < commands.length; pc++) {
            const pointer = this.#pointer;
            switch (commands[pc]) {
                case 'Ko':
                    cells[pointer] = (cells[pointer] + 1) & 0xff;
                    break;
                case 'kO':
                    cells[pointer] = (cells[pointer] - 1) & 0xff;
                    break;
                case 'Kudah':
                    if (++this.#pointer === cells.length) cells.push(0);
                    break;
                case 'kudah':
                    if (pointer === 0) throw new RangeError('Cannot move left of the first cell');
                    this.#pointer--;
                    break;
                case 'Kukarek':
                    this.#result += String.fromCharCode(cells[pointer]);
                    break;
                case 'Kud':
                    if (cells[pointer] === 0) pc = jumps.get(pc);
                    break;
                case 'kud':
                    if (cells[pointer] !== 0) pc = jumps.get(pc);
                    break;
            }
        }
    }
}
