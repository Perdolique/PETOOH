import { StateEffect } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { Range } from '@codemirror/state'
import type { Analysis } from './execution'
import { atOrAfter, commandAt } from './positions'
import type { Breakpoints } from './positions'
import { colours } from './commands'

interface Marks {
  program?: Analysis
  points: Breakpoints
  pc: number
}

export const paint = StateEffect.define<Marks>()

function highlight(view: EditorView, marks?: Marks) {
  if (!marks?.program) return Decoration.none
  const { ranges, jumps, problem } = marks.program
  const { doc, selection } = view.state
  const cursor = commandAt(ranges, selection.main.head)
  const pair = jumps.get(cursor)
  const spans: Range<Decoration>[] = []
  for (const visible of view.visibleRanges) {
    let index = atOrAfter(ranges, visible.from)
    while (index * 2 < ranges.length) {
      const from = ranges[index * 2]
      if (from >= visible.to) break
      const to = ranges[index * 2 + 1]
      const text = doc.sliceString(from, to)
      const group = colours.get(text)
      const classes = ['call', 'call-' + group]
      if (marks.pc === index) classes.push('next')
      if (marks.points.has(from)) classes.push('point')
      if (pair !== undefined && (pair === index || cursor === index)) classes.push('pair')
      const className = classes.join(' ')
      const mark = Decoration.mark({ class: className })
      const span = mark.range(from, to)
      spans.push(span)
      index++
    }
  }
  if (problem && problem.offset < doc.length) {
    const mark = Decoration.mark({ class: 'invalid' })
    const index = atOrAfter(ranges, problem.offset)
    const end = ranges[2 * index + 1] ?? problem.offset + 1
    const span = mark.range(problem.offset, end)
    spans.push(span)
  }
  return Decoration.set(spans, true)
}

export const syntax = ViewPlugin.fromClass(class {
  marks?: Marks
  decorations = Decoration.none

  update(update: ViewUpdate) {
    let changed = update.viewportChanged || update.selectionSet || update.docChanged
    if (update.docChanged) this.marks = undefined
    for (const transaction of update.transactions) {
      for (const effect of transaction.effects) {
        if (effect.is(paint)) {
          this.marks = effect.value
          changed = true
        }
      }
    }
    if (changed) this.decorations = highlight(update.view, this.marks)
  }
}, {
  provide: plugin => EditorView.outerDecorations.of(view => view.plugin(plugin)?.decorations ?? Decoration.none),
})
