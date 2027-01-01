import type { Completion, CompletionContext } from '@codemirror/autocomplete'

export const commands = [
  { label: 'Ko', detail: 'Add one', group: 'sum' },
  { label: 'kO', detail: 'Subtract one', group: 'sum' },
  { label: 'Kudah', detail: 'Move right', group: 'move' },
  { label: 'kudah', detail: 'Move left', group: 'move' },
  { label: 'Kukarek', detail: 'Write a byte', group: 'write' },
  { label: 'kukarek', detail: 'Read a byte', group: 'write' },
  { label: 'Kud', detail: 'Open a loop', group: 'loop' },
  { label: 'kud', detail: 'Close a loop', group: 'loop' },
] as const

const groups = commands.map(call => [call.label, call.group] as const)
export const colours = new Map<string, string>(groups)

export function complete(context: CompletionContext) {
  const match = context.matchBefore(/[a-z]+/iu)
  const word = match?.text ?? ''
  for (let length = Math.min(word.length, 7); length > 0; length--) {
    const prefix = word.slice(-length)
    const options: Completion[] = commands.filter(call => call.label.startsWith(prefix) && call.label !== prefix)
    if (options.length) return { from: context.pos - length, options, filter: false }
    if (colours.has(prefix)) break
  }
  if (context.explicit) return { from: context.pos, options: commands, filter: false }
  return null
}
