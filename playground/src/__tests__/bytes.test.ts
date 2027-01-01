import { describe, expect, test } from 'vitest'
import { editText, fromHex, readProgram, TextHistory, toHex, toText } from '../bytes'
import { makeFragment, readFragment } from '../share'

describe('Raw files and bytes', () => {
  test('only re-encodes the edited range around malformed UTF-8 and line breaks', () => {
    const input = Uint8Array.of(0xe2, 0x82, 13, 10, 65, 13, 0xff)
    expect(toHex(editText(input, '�\n🐓\n�'))).toBe('E2 82 0D 0A F0 9F 90 93 0D FF')
    const emoji = Uint8Array.of(255, 0xf0, 0x9f, 0x90, 0x93, 254)
    expect(toHex(editText(emoji, '�🐔�'))).toBe('FF F0 9F 90 94 FE')
    const repeated = Uint8Array.of(255, 254, 253)
    expect(toHex(editText(repeated, '��', { from: 1, to: 2 }))).toBe('FF FD')
    expect(toHex(editText(repeated, '���', { from: 1, to: 2 }))).toBe('FF EF BF BD FD')
  })

  test('matches grouped undo and redo to the original bytes and drops abandoned edits', () => {
    const history = new TextHistory()
    const input = Uint8Array.of(255, 13, 10)
    const one = history.edit(input, '�')
    const empty = history.edit(one, '')
    const restored = history.edit(empty, '�\n', undefined, 'historyUndo')
    expect(restored).toEqual(input)
    expect(history.edit(restored, '', undefined, 'historyRedo')).toEqual(empty)
    const again = history.edit(empty, '�\n', undefined, 'historyUndo')
    const changed = history.edit(again, '�K\n')
    expect(changed).toEqual(Uint8Array.of(255, 75, 13, 10))
    expect(history.edit(changed, '�\n', undefined, 'historyUndo')).toEqual(input)
  })

  test('preserves both byte order marks for the parser and rejects broken UTF-8', () => {
    const bytes = new TextEncoder().encode('\uFEFF\uFEFFKo\r\nKo')
    expect(readProgram(bytes)).toBe('\uFEFF\uFEFFKo\nKo')
    const invalid = Uint8Array.of(255)
    expect(() => readProgram(invalid)).toThrow(TypeError)
  })

  test('round trips every byte across lines without decoding it as text', () => {
    const data = Uint8Array.from({ length: 256 }, (_, i) => i)
    const display = toHex(data)
    expect(fromHex(display)).toEqual(data)
    expect(fromHex('ff00 0d\n0a 8041')).toEqual(Uint8Array.of(255, 0, 13, 10, 128, 65))
    expect(toText(data)).toContain('�')
    expect(fromHex('ff0')).toBeUndefined()
    expect(fromHex('zz')).toBeUndefined()
  })
})

describe('Program links', () => {
  test('shares unfinished code and only the bytes the sender includes', async () => {
    const input = Uint8Array.of(255, 0, 13, 10, 128, 65)
    const code = 'Kukarek Kud'
    const both = await makeFragment(code, input)
    const onlyCode = await makeFragment(code)
    expect(both.startsWith('#v1.')).toBe(true)
    await expect(readFragment(both)).resolves.toEqual({ code, input })
    await expect(readFragment(onlyCode)).resolves.toEqual({ code, input: new Uint8Array() })
  })

  test('allows empty programs but rejects incomplete and unknown formats', async () => {
    const hash = await makeFragment('')
    await expect(readFragment(hash)).resolves.toEqual({ code: '', input: new Uint8Array() })
    const short = hash.slice(0, -2)
    await expect(readFragment(short)).rejects.toThrow()
    await expect(readFragment('#v2.invalid')).rejects.toThrow()
  })

  test('keeps URL-safe encoding across chunks, including FF and 00', async () => {
    const input = Uint8Array.from({ length: 131073 }, (_, index) => index)
    const hash = await makeFragment('kukarek Kukarek', input)
    expect(hash).toMatch(/^#v1\.[A-Za-z0-9_-]+$/u)
    const result = await readFragment(hash)
    expect(result.input.length).toBe(input.length)
    expect(result.input.every((value, index) => value === input[index])).toBe(true)
    await expect(readFragment(hash + '=')).rejects.toThrow()
  })
})
