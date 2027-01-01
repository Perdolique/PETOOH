import { Machine } from '../../JavaScript/petooh.js'

export const outputLimit = 1024 * 1024

export interface Problem {
  offset: number
  message: string
}

export interface Analysis {
  ranges: Uint32Array
  jumps: Map<number, number>
  problem?: Problem
}

export function compile(source: string) {
  const ranges: number[] = []
  let machine: Machine | undefined
  let problem: Problem | undefined
  try {
    machine = new Machine(source, (from: number, to: number) => ranges.push(from, to))
  } catch (error) {
    if (!(error instanceof SyntaxError) || !('offset' in error) || typeof error.offset !== 'number') throw error
    const message = error.message.split(' at instruction')[0]
    problem = { offset: error.offset, message }
  }
  const positions = Uint32Array.from(ranges)
  const jumps = machine?.jumps ?? new Map()
  const analysis: Analysis = { ranges: positions, jumps, problem }
  return { machine, analysis }
}

export type Action = 'run' | 'step' | 'cursor' | 'continue'
export type Status = 'running' | 'paused' | 'breakpoint' | 'cursor' | 'full' | 'done' | 'error'

export interface Frame {
  status: Status
  pc: number
  steps: number
  pointer: number
  start: number
  cells: Uint8Array
  previous?: number
  read: number
  output: Uint8Array
  error?: string
}

export class Execution {
  readonly machine: Machine
  readonly input: Uint8Array
  breakpoints = new Set<number>()
  status: Status = 'paused'
  steps = 0
  read = 0
  written = 0
  private sent = 0
  private readonly bytes = new Uint8Array(outputLimit)
  private previous?: number
  private target?: number
  private skipPoint = false
  private single = false
  private error?: string

  constructor(machine: Machine, input: Uint8Array) {
    this.machine = machine
    this.input = input
    machine.cells.fill(0)
    machine.pc = 0
    machine.pointer = 0
  }

  private readByte = () => {
    if (this.read === this.input.length) return 0
    return this.input[this.read++]
  }

  private writeByte = (byte: number) => {
    this.bytes[this.written++] = byte
  }

  begin(action: Action, target?: number) {
    if (this.status === 'full') {
      if (action !== 'continue') return
      this.written = 0
      this.sent = 0
    }
    this.single = action === 'step'
    this.skipPoint = this.single || this.status === 'breakpoint' || this.status === 'cursor' || action === 'continue'
    if (this.single || action === 'cursor') this.target = target
    this.status = 'running'
  }

  advance(budget: number) {
    const machine = this.machine
    while (this.status === 'running') {
      const pc = machine.pc
      const command = machine.commands[pc]
      if (!command) {
        this.status = 'done'
        return
      }
      if (pc === this.target) {
        this.target = undefined
        this.status = 'cursor'
        return
      }
      if (!this.skipPoint && this.breakpoints.has(pc)) {
        this.status = 'breakpoint'
        return
      }
      if (this.written === outputLimit && command === 'Kukarek') {
        this.status = 'full'
        return
      }
      if (budget <= 0) return
      this.skipPoint = false
      const at = machine.pointer
      const old = machine.cells[at]
      try {
        machine.step(this.readByte, this.writeByte)
      } catch (error) {
        if (!(error instanceof RangeError)) throw error
        this.status = 'error'
        this.error = at === 0 ? 'You’re at cell 0. No nests to the left.' : 'You’re at cell 65,535. No nests to the right.'
        return
      }
      this.previous = machine.cells[at] === old ? undefined : old
      this.steps++
      budget--
      if (this.single) {
        if (machine.pc === machine.commands.length) this.status = 'done'
        else this.status = this.breakpoints.has(machine.pc) ? 'breakpoint' : 'paused'
        return
      }
    }
  }

  frame(): Frame {
    const { pointer, cells, pc } = this.machine
    const first = pointer < 12 ? 0 : pointer - 5
    const start = Math.min(first, cells.length - 12)
    const window = cells.slice(start, start + 12)
    const output = this.bytes.slice(this.sent, this.written)
    this.sent = this.written
    return {
      status: this.status,
      pc,
      steps: this.steps,
      pointer,
      start,
      cells: window,
      previous: this.previous,
      read: this.read,
      output,
      error: this.error,
    }
  }
}
