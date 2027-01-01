const hex = Array.from({ length: 256 }, (_, n) => n.toString(16).padStart(2, '0').toUpperCase())

export function toHex(bytes: Uint8Array, separator = '\n') {
  const lines: string[] = []
  for (let i = 0; i < bytes.length; i += 16) {
    const row = bytes.subarray(i, i + 16)
    const digits = Array.from(row, value => hex[value])
    lines.push(digits.join(' '))
  }
  return lines.join(separator)
}

export function fromHex(value: string) {
  const digits = value.replace(/\s/gu, '')
  if (digits.length % 2 || /[^\da-f]/iu.test(digits)) return
  const bytes = new Uint8Array(digits.length / 2)
  for (let i = 0; i < digits.length; i += 2) {
    const pair = digits.slice(i, i + 2)
    bytes[i / 2] = Number.parseInt(pair, 16)
  }
  return bytes
}

export function toText(bytes: Uint8Array) {
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
  return decoder.decode(bytes)
}

export function readProgram(bytes: Uint8Array) {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  const code = decoder.decode(bytes)
  return normalise(code)
}

export function normalise(code: string) {
  return code.replace(/\r\n?/gu, '\n')
}

export interface Selection {
  from: number
  to: number
}

function byteOffset(bytes: Uint8Array, position: number, length: number) {
  if (position === 0) return 0
  if (position === length) return bytes.length
  // Use the longest matching prefix so a CRLF or a broken UTF-8 sequence stays together.
  let low = position
  const remaining = length - position
  let high = bytes.length - remaining
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    const prefix = bytes.subarray(0, middle)
    const decoded = toText(prefix)
    const text = normalise(decoded)
    if (text.length <= position) low = middle
    else high = middle - 1
  }
  return low
}

interface Change {
  from: number
  removed: Uint8Array
  inserted: Uint8Array
}

function replaceBytes(bytes: Uint8Array, from: number, to: number, inserted: Uint8Array) {
  const result = new Uint8Array(from + inserted.length + bytes.length - to)
  const head = bytes.subarray(0, from)
  const tail = bytes.subarray(to)
  result.set(head)
  result.set(inserted, from)
  result.set(tail, from + inserted.length)
  return result
}

export function editText(bytes: Uint8Array, value: string, selection?: Selection, history?: Change[]) {
  const encoder = new TextEncoder()
  const text = toText(bytes)
  if (!history?.length && !text.includes('\r') && !text.includes('�')) return encoder.encode(value)
  const before = normalise(text)
  const left = selection?.from ?? before.length
  const right = selection?.to ?? 0
  let start = 0
  while (start < left && start < before.length && before[start] === value[start]) start++
  if (start && /[\uD800-\uDBFF]/u.test(before[start - 1])) start--
  let end = before.length
  let nextEnd = value.length
  while (end > right && end > start && nextEnd > start && before[end - 1] === value[nextEnd - 1]) {
    end--
    nextEnd--
  }
  if (end < before.length && /[\uDC00-\uDFFF]/u.test(before[end])) {
    end++
    nextEnd++
  }
  const from = byteOffset(bytes, start, before.length)
  const to = start === end ? from : byteOffset(bytes, end, before.length)
  const change = value.slice(start, nextEnd)
  const inserted = encoder.encode(change)
  if (history) {
    const removed = bytes.slice(from, to)
    history.push({ from, removed, inserted })
  }
  return replaceBytes(bytes, from, to, inserted)
}

export class TextHistory {
  private past: Change[] = []
  private future: Change[] = []

  step(bytes: Uint8Array, undo: boolean) {
    const source = undo ? this.past : this.future
    const target = undo ? this.future : this.past
    const change = source.pop()
    if (!change) return
    target.push(change)
    const remove = undo ? change.inserted : change.removed
    const insert = undo ? change.removed : change.inserted
    const end = change.from + remove.length
    const result = replaceBytes(bytes, change.from, end, insert)
    const offset = change.from + insert.length
    return { result, offset }
  }

  edit(bytes: Uint8Array<ArrayBuffer>, value: string, selection?: Selection, type?: string) {
    const undo = type === 'historyUndo'
    if (undo || type === 'historyRedo') {
      // The browser can undo several keystrokes together. Match its text to the original bytes.
      let restored = this.step(bytes, undo)
      while (restored) {
        const text = toText(restored.result)
        const visible = normalise(text)
        if (visible === value) return restored.result
        restored = this.step(restored.result, undo)
      }
      this.past = []
      selection = undefined
    }
    this.future = []
    return editText(bytes, value, selection, this.past)
  }
}

export function download(name: string, data: Uint8Array) {
  const file = new Blob([data.slice()], { type: 'application/octet-stream' })
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}

export function count(value: number, unit: string) {
  const amount = value.toLocaleString('en-GB')
  const suffix = value === 1 ? '' : 's'
  return `${amount} ${unit}${suffix}`
}
