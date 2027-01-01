<template>
  <section :class="$style.component" aria-label="Code">
    <div :class="$style.bar">
      <h2>Code</h2>
      <button type="button" :class="$style.point" :disabled="noCommand" :aria-pressed="atPoint"
              :title="pointTitle" :aria-label="pointLabel" aria-keyshortcuts="F9" @click="togglePoint">
        <Icon name="point" />
      </button>
      <button type="button" :class="$style.tool" :disabled="noCommand" :aria-disabled="cannotTarget" aria-label="Run to cursor"
              title="Run to cursor (Ctrl + F10)" aria-keyshortcuts="Control+F10" @click="runToCursor">
        <Icon name="target" />
      </button>
      <span :class="$style.status">{{ status }}</span>
    </div>
    <div ref="host" :class="$style.host" @wheel.capture.passive="inspect" @pointerdown.capture="inspect"
         @keydown.capture="inspect"></div>
    <button v-if="warning" :id="issueId" type="button" :class="$style.issue" aria-live="polite" title="Go to error" @click="showProblem">
      {{ warning }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { autocompletion, closeCompletion, completionStatus } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, invertedEffects, isolateHistory, undo } from '@codemirror/commands'
import { openSearchPanel, searchKeymap } from '@codemirror/search'
import { EditorState, MapMode, StateEffect } from '@codemirror/state'
import { EditorView, keymap, lineNumbers } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { Draft } from './draft'
import type { Analysis } from './execution'
import { commandAt } from './positions'
import type { Breakpoints } from './positions'
import { complete } from './commands'
import { paint, syntax } from './marks'
import Icon from './Icon.vue'

interface Props {
  draft: Draft
  program?: Analysis
  points: Breakpoints
  pc: number
  running: boolean
  status: string
  busy: boolean
  error?: string
}

interface Emits {
  edit: [code: string]
  replace: [draft: Draft]
  points: [offsets: Breakpoints]
  target: [index: number]
}

const { draft, program, points, pc, running, busy, error } = defineProps<Props>()
const emit = defineEmits<Emits>()
const host = useTemplateRef('host')
const cursor = ref(0)
type Replacement = Pick<Draft, 'code' | 'name'> | Draft
const swap = StateEffect.define<Replacement>()
const issueId = useId()
let view: EditorView
let inspecting = false

const index = computed(() => {
  if (!program) return -1
  return commandAt(program.ranges, cursor.value)
})
const noCommand = computed(() => index.value < 0)
const cannotTarget = computed(() => noCommand.value || busy)
const atPoint = computed(() => {
  if (!program || noCommand.value) return false
  const offset = program.ranges[index.value * 2]
  return points.has(offset)
})
const pointLabel = computed(() => atPoint.value ? 'Remove breakpoint' : 'Set breakpoint')
const pointTitle = computed(() => pointLabel.value + ' (F9 or Alt + click a command)')
const warning = computed(() => {
  const problem = program?.problem
  if (!problem) return error
  const before = draft.code.slice(0, problem.offset)
  const lines = before.split('\n')
  const column = problem.offset - before.lastIndexOf('\n')
  return `${problem.message} · Line ${lines.length}, column ${column}`
})

onMounted(() => {
  const parent = host.value
  if (!parent) return
  const state = EditorState.create({
    doc: draft.code,
    extensions: [
      lineNumbers(), history(), syntax, EditorView.lineWrapping,
      EditorView.contentAttributes.of(() => {
        const attrs: Record<string, string> = {
          'aria-label': 'PETOOH source',
          autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
        }
        if (program?.problem) {
          attrs['aria-invalid'] = 'true'
          attrs['aria-describedby'] = issueId
        }
        return attrs
      }),
      autocompletion({ override: [complete], selectOnOpen: false, activateOnTypingDelay: 100 }),
      keymap.of([
        { key: 'F9', run: togglePoint },
        { key: 'Ctrl-F10', run: runToCursor },
        ...defaultKeymap, ...historyKeymap, ...searchKeymap,
      ]),
      invertedEffects.of(transaction => {
        for (const effect of transaction.effects) {
          if (!effect.is(swap)) continue
          const previous = 'input' in effect.value ? draft : { name: draft.name, code: draft.code }
          const inverse = swap.of(previous)
          return [inverse]
        }
        return []
      }),
      EditorView.domEventHandlers({
        blur(_, editor) {
          if (completionStatus(editor.state) === 'pending') closeCompletion(editor)
        },
        mousedown(event, editor) {
          if (!event.altKey || event.button !== 0 || !program) return false
          const hit = editor.posAndSideAtCoords(event)
          if (!hit) return false
          const pos = hit.assoc < 0 ? hit.pos - 1 : hit.pos
          const selected = commandAt(program.ranges, pos)
          if (selected < 0) return false
          const offset = program.ranges[selected * 2]
          editor.dispatch({ selection: { anchor: offset } })
          flipPoint(selected)
          return true
        },
      }),
      EditorView.updateListener.of(onUpdate),
    ],
  })
  view = new EditorView({ parent, state })
  repaint()
})

onBeforeUnmount(() => view?.destroy())
watch(() => [pc, running, program, points] as const, ([current, playing], [previous, wasPlaying]) => {
  if (playing !== wasPlaying) inspecting = false
  const stopped = wasPlaying && !playing
  const advanced = current !== previous && !inspecting
  const follow = stopped || advanced
  repaint(follow)
})

function inspect() {
  if (running) inspecting = true
}

function repaint(follow = false) {
  const effect = paint.of({ program, points, pc })
  if (!follow || !program || pc < 0) {
    view.dispatch({ effects: effect })
    return
  }
  const pos = program.ranges[pc * 2]
  const scroll = EditorView.scrollIntoView(pos, { y: 'nearest', yMargin: 30 })
  view.dispatch({ effects: [effect, scroll] })
}

function onUpdate(update: ViewUpdate) {
  cursor.value = update.state.selection.main.head
  for (const transaction of update.transactions) {
    for (const effect of transaction.effects) {
      if (effect.is(swap)) {
        const empty: Breakpoints = new Map()
        const next = 'input' in effect.value ? effect.value : { ...draft, ...effect.value }
        emit('points', empty)
        emit('replace', next)
        return
      }
    }
  }
  if (!update.docChanged) return
  const offsets: Breakpoints = new Map()
  for (const [point, label] of points) {
    const next = update.changes.mapPos(point, 1, MapMode.TrackAfter)
    if (next !== null) offsets.set(next, label)
  }
  emit('points', offsets)
  const source = update.state.doc.toString()
  emit('edit', source)
}

function flipPoint(command: number) {
  if (!program) return
  const offset = program.ranges[command * 2]
  const next = new Map(points)
  if (next.has(offset)) next.delete(offset)
  else {
    const end = program.ranges[command * 2 + 1]
    const label = draft.code.slice(offset, end)
    next.set(offset, label)
  }
  emit('points', next)
}

function togglePoint() {
  if (!program || noCommand.value) return false
  flipPoint(index.value)
  return true
}

function runToCursor() {
  if (cannotTarget.value) return false
  emit('target', index.value)
  return true
}

function showProblem() {
  const pos = program?.problem?.offset ?? program?.ranges[pc * 2]
  if (pos === undefined) return
  view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
  view.focus()
}

function replace(next: Replacement) {
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: next.code },
    selection: { anchor: 0 },
    effects: swap.of(next),
    annotations: isolateHistory.of('full'),
    scrollIntoView: true,
  })
}

function insert(call: string) {
  const update = view.state.replaceSelection(call)
  view.dispatch({ ...update, annotations: isolateHistory.of('full'), scrollIntoView: true })
  view.focus()
}

function find() {
  openSearchPanel(view)
}

function revert() {
  undo(view)
  view.focus()
}

function focus() {
  view.focus()
}

defineExpose({ replace, insert, find, revert, focus })
</script>

<style module>
.component {
  display: grid;
  grid-template-rows: var(--header) minmax(0, 1fr) auto;
  background: var(--sheet);
  overflow: hidden;
  border-radius: var(--edge);
}
.bar {
  display: flex;
  align-items: center;
  padding-inline: var(--inset);
  h2 { margin-right: 10px; }
}
.tool, .point {
  width: 35px;
  min-height: 34px;
  color: var(--soft);
}
.point[aria-pressed=true] {
  background: var(--beam);
  color: var(--cue);
  svg path { fill: currentColor; }
}
.status { color: var(--soft); margin-left: auto; font-size: 13px; white-space: nowrap; }
.host {
  overflow: hidden;
  margin-bottom: 12px;
}
.issue {
  border-radius: 0;
  color: var(--cue);
  justify-content: flex-start;
  background: var(--beam);
  font-size: 13px;
  padding: 6px var(--inset);
  text-align: left;
}
@media (max-width: 720px) {
  .status { font-size: 12px; }
  .tool, .point { width: 40px; min-height: 40px; }
  .host { margin-bottom: 6px; }
}
@media (max-width: 360px) {
  .bar h2 { margin-right: 2px; }
  .tool, .point { width: 35px; }
  .status { font-size: 11px; }
}
</style>
