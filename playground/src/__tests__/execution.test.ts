import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { Machine } from '../../../JavaScript/petooh.js'
import { compile, Execution, outputLimit } from '../execution'

const echo = readFileSync('../tests/io/repeat.koko', 'utf8')

function run(source: string, input = new Uint8Array()) {
  const machine = new Machine(source)
  return new Execution(machine, input)
}

describe('Source positions', () => {
  test('keeps neighbouring calls separate and pairs nested loops', () => {
    const { analysis } = compile('KoKo Kud Kudkud kud')
    expect(Array.from(analysis.ranges)).toEqual([0, 2, 2, 4, 5, 8, 9, 12, 12, 15, 16, 19])
    expect(analysis.jumps.get(2)).toBe(5)
    expect(analysis.jumps.get(4)).toBe(3)
  })

  test('keeps the editor useful before a chick has closed its loop', () => {
    const { analysis, machine } = compile('Kukarek Kud')
    expect(analysis.problem).toEqual({ offset: 8, message: 'Unmatched Kud' })
    expect(Array.from(analysis.ranges)).toEqual([0, 7, 8, 11])
    expect(machine).toBeUndefined()
  })
})

describe('Stepping and running', () => {
  test('checks the same closing call again after one step through an empty loop', () => {
    const session = run('Ko Kudkud')
    session.breakpoints.add(2)
    for (const steps of [2, 3, 4]) {
      const action = steps === 3 ? 'step' : 'run'
      session.begin(action)
      session.advance(100)
      expect(session.frame()).toMatchObject({ status: 'breakpoint', pc: 2, steps })
    }
  })

  test('runs to the cursor once and reports only new bytes', () => {
    const session = run(echo, Uint8Array.of(75, 65))
    session.begin('cursor', 2)
    session.advance(100)
    expect(session.frame()).toMatchObject({ status: 'cursor', read: 1, pc: 2, steps: 2 })
    session.begin('step')
    session.advance(100)
    expect(session.frame()).toMatchObject({ status: 'paused', steps: 3, output: Uint8Array.of(75) })
    session.begin('run')
    session.advance(100)
    expect(session.frame()).toMatchObject({ status: 'done', steps: 8, read: 2, output: Uint8Array.of(65) })
  })

  test('keeps the byte printed before a pointer error and resets a reused machine', () => {
    const session = run('Ko Kukarek kudah')
    session.begin('run')
    session.advance(20)
    expect(session.frame()).toMatchObject({ status: 'error', steps: 2, pc: 2, output: Uint8Array.of(1) })
    const fresh = new Execution(session.machine, new Uint8Array())
    const frame = fresh.frame()
    expect(frame.pc).toBe(0)
    expect(frame.cells[0]).toBe(0)
  })

  test.each([
    { end: 'EOF', input: [75], read: 1 },
    { end: 'NUL', input: [75, 0, 65], read: 2 },
  ])('counts real bytes only when the echo stops at $end', ({ input, read }) => {
    const bytes = Uint8Array.from(input)
    const session = run(echo, bytes)
    session.begin('run')
    session.advance(100)
    expect(session.frame()).toMatchObject({ read, output: Uint8Array.of(75) })
  })
})

describe('Output limit', () => {
  test('finishes after exactly one full portion', () => {
    const input = new Uint8Array(outputLimit).fill(75)
    const session = run(echo, input)
    session.begin('run')
    session.advance(outputLimit * 4)
    expect(session.status).toBe('done')
    const { output } = session.frame()
    expect(output.byteLength).toBe(outputLimit)
    expect(output.at(-1)).toBe(75)
  })

  test('keeps the pending call across two full portions, even on Step', () => {
    const input = new Uint8Array(outputLimit * 2 + 1).fill(75)
    input[outputLimit - 1] = 255
    input[outputLimit * 2 - 1] = 254
    input[outputLimit * 2] = 65
    const session = run(echo, input)
    session.begin('run')
    for (const portion of [1, 2]) {
      session.advance(outputLimit * 4)
      const frame = session.frame()
      expect(frame.status).toBe('full')
      expect(frame.pc).toBe(2)
      expect(frame.read).toBe(portion * outputLimit + 1)
      expect(frame.steps).toBe(3 * portion * outputLimit + 2)
      const previous = input.subarray((portion - 1) * outputLimit, portion * outputLimit)
      const saved = Buffer.from(frame.output)
      expect(saved.equals(previous)).toBe(true)
      session.begin('step')
      session.advance(1)
      expect(session.steps).toBe(frame.steps)
      session.begin('continue')
    }
    session.advance(100)
    expect(session.frame()).toMatchObject({ status: 'done', output: Uint8Array.of(65) })
  })
})
