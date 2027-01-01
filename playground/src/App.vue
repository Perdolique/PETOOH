<template>
  <div v-if="ready" :class="$style.component" @dragover.capture="over" @drop.capture="drop">
    <Toolbar :key="documentId" :draft="draft" @example="choose" @insert="editor?.insert($event)" @open="open"
             @find="editor?.find()" @revert="editor?.revert()" />
    <main :class="$style.work">
      <div :class="$style.panels">
        <CodeEditor ref="editor" :key="documentId" :draft="draft" :program="analysis" :points="points"
                    :pc="pc" :running="running" :status="status" :busy="busy" :error="error"
                    @edit="edit" @replace="replace" @points="changePoints" @target="execute('cursor', { target: $event })" />
        <div :class="$style.io">
          <OutputPanel ref="panel" :bytes="output" :rooster="rooster" :full="full" @more="execute('continue')" />
          <InputPanel :draft="draft" :read="snapshot?.read" @feed="feed" @mode="changeMode" />
        </div>
      </div>
      <MemoryTape :frame="snapshot" />
    </main>
    <Playback ref="playback" :phase="phase" :speed="speed" :blocked="blocked" @toggle="toggle" @step="execute('step')"
              @stop="stop" @speed="changeSpeed" />
    <div v-if="warning" :class="$style.warning">
      <span role="alert">{{ warning }}</span>
      <button type="button" aria-label="Dismiss" @click="dismiss"><Icon name="close" /></button>
    </div>
    <span :class="$style.live" role="status">{{ announcement }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { count, readProgram } from './bytes'
import { openStorage, readDraft, saveDraft } from './draft'
import type { Draft } from './draft'
import { portrait } from './examples'
import type { Example } from './examples'
import { readFragment } from './share'
import { useInterpreter } from './useInterpreter'
import CodeEditor from './CodeEditor.vue'
import Icon from './Icon.vue'
import InputPanel from './InputPanel.vue'
import MemoryTape from './MemoryTape.vue'
import OutputPanel from './OutputPanel.vue'
import Playback from './Playback.vue'
import Toolbar from './Toolbar.vue'

const initial = exampleDraft(portrait)
const draft = shallowRef<Draft>(initial)
const editor = useTemplateRef('editor')
const panel = useTemplateRef('panel')
const playback = useTemplateRef('playback')
const documentId = ref(0)
const ready = ref(false)
const notice = ref('')
const storageWarning = ref('')
const warning = computed(() => notice.value || storageWarning.value)
let db: IDBDatabase | undefined
let generation = 0
let saveNumber = 0
let pendingLink: string | undefined

const {
  phase, snapshot, output, points, analysis, running, blocked, pc, speed, full,
  execute, load, stop, toggle, changeSpeed, changePoints,
} = useInterpreter(draft)

const rooster = computed(() => draft.value.code === portrait.code)
const busy = computed(() => running.value || blocked.value || full.value)
const error = computed(() => {
  if (phase.value === 'failed') return 'The interpreter stopped responding. Press Reset to restart it.'
  return snapshot.value?.error
})
const labels = {
  ready: 'Ready', checking: 'Checking', running: 'Running', done: 'Done', paused: 'Paused',
  breakpoint: 'Breakpoint', cursor: 'At cursor', full: 'Output full', error: 'Stopped',
  syntax: 'Syntax error', failed: 'Stopped',
}
const status = computed(() => {
  const title = labels[phase.value]
  const steps = count(snapshot.value?.steps ?? 0, 'step')
  return title + ' · ' + steps
})
const announcement = computed(() => {
  if (running.value) return 'Running'
  const state = snapshot.value
  if (!state) return status.value
  const value = state.cells[state.pointer - state.start]
  const length = count(output.value.length, 'byte')
  const summary = `${status.value}. Cell ${state.pointer} holds ${value}. Output ${length}.`
  const ranges = analysis.value?.ranges
  if (!ranges || pc.value < 0 || state.error) return summary
  const from = ranges[state.pc * 2]
  const to = ranges[state.pc * 2 + 1]
  const label = draft.value.code.slice(from, to)
  const before = draft.value.code.slice(0, from)
  const line = before.split('\n').length
  const column = from - before.lastIndexOf('\n')
  return `${summary} Next ${label} at line ${line}, column ${column}.`
})

watch(full, async limit => {
  if (limit && playback.value?.hasActionFocus()) {
    await nextTick()
    panel.value?.focusDownload()
  } else if (!limit && panel.value?.hasActionFocus()) {
    await nextTick()
    playback.value?.focusRun()
  }
})

onMounted(async () => {
  let saved: Draft | undefined
  try {
    db = await openStorage()
    saved = await readDraft(db)
  } catch (problem) {
    console.error('Could not open the draft', problem)
    db?.close()
    db = undefined
    storageWarning.value = 'Draft storage is unavailable. Download your code before leaving.'
  }
  if (saved) draft.value = saved
  window.addEventListener('hashchange', importLink)
  if (location.hash) return importLink()
  const firstVisit = !!db && !saved
  if (firstVisit) persist()
  ready.value = true
  load(firstVisit)
})

onBeforeUnmount(() => {
  generation++
  window.removeEventListener('hashchange', importLink)
  db?.close()
})

function exampleDraft(example: Example): Draft {
  return { code: example.code, name: example.name, input: example.input, hex: false }
}

async function persist() {
  if (!db) return
  const current = ++saveNumber
  try {
    await saveDraft(db, draft.value)
    if (current === saveNumber) storageWarning.value = ''
  } catch (problem) {
    console.error('Could not save the draft', problem)
    if (current === saveNumber) storageWarning.value = 'Could not save your draft. Download your code before leaving.'
  }
}

function dismiss(event: MouseEvent) {
  const focused = document.activeElement === event.currentTarget
  if (notice.value) notice.value = ''
  else storageWarning.value = ''
  if (focused && !warning.value) editor.value?.focus()
}

function choose(item: Example) {
  const next = exampleDraft(item)
  editor.value?.replace(next)
}

function clearFragment() {
  const path = location.pathname + location.search
  history.replaceState(null, '', path)
}

function cancelImport() {
  generation++
  if (pendingLink && pendingLink === location.hash) clearFragment()
  pendingLink = undefined
}

function replace(next: Draft) {
  cancelImport()
  draft.value = next
  persist()
  load()
}

function edit(code: string) {
  const next = { ...draft.value, code }
  replace(next)
}

function feed(input: Draft['input'], unfinished?: string) {
  cancelImport()
  stop()
  draft.value = { ...draft.value, input, unfinished }
  persist()
}

function changeMode(hex: boolean) {
  if (hex === draft.value.hex) return
  draft.value = { ...draft.value, hex }
}

function over(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
}

function drop(event: DragEvent) {
  const files = event.dataTransfer?.files
  if (!files?.length) return
  event.preventDefault()
  event.stopPropagation()
  if (files.length === 1) void open(files[0])
  else notice.value = 'Drop one .koko file at a time.'
}

async function open(file: File) {
  cancelImport()
  const ticket = generation
  const name = file.name.toLowerCase()
  if (!name.endsWith('.koko')) {
    notice.value = 'Choose a .koko file.'
    return
  }
  try {
    const data = await file.arrayBuffer()
    if (ticket !== generation) return
    const bytes = new Uint8Array(data)
    const code = readProgram(bytes)
    const next = { name: file.name, code }
    notice.value = ''
    editor.value?.replace(next)
  } catch (problem) {
    if (ticket !== generation) return
    console.error('Could not open the program file', problem)
    notice.value = problem instanceof TypeError ? 'The file is not valid UTF-8.' : 'Could not read the file. Try another one.'
  }
}

async function importLink() {
  const hash = location.hash
  const ticket = ++generation
  pendingLink = hash
  try {
    if (!hash) return
    const data = await readFragment(hash)
    if (ticket !== generation || location.hash !== hash) return
    const next = { ...data, name: 'shared.koko', hex: false }
    documentId.value++
    const empty = new Map<number, string>()
    changePoints(empty)
    draft.value = next
    persist()
    if (ready.value) load()
    clearFragment()
    notice.value = ''
  } catch (problem) {
    if (ticket !== generation || location.hash !== hash) return
    console.error('Could not read the program link', problem)
    notice.value = 'This link is incomplete or invalid. Your draft is unchanged.'
  } finally {
    if (ticket === generation) {
      pendingLink = undefined
      if (!ready.value) {
        ready.value = true
        load()
      }
    }
  }
}
</script>

<style module>
.component {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 68px minmax(0, 1fr) auto;
  padding-inline: clamp(16px, 2.4vw, 36px);
  height: 100dvh;
  min-height: 480px;
  max-width: 1800px;
  margin-inline: auto;
}
.work { display: grid; grid-template-rows: minmax(0, 1fr) auto; min-height: 0; }
.panels { display: grid; grid-template-columns: minmax(0, 1.22fr) minmax(0, 1fr); gap: 12px; min-height: 0; }
.io {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  border-radius: var(--edge);
  background: var(--sheet);
  overflow: hidden;
}
.warning {
  position: fixed;
  inset: auto 0 84px;
  margin-inline: auto;
  background: var(--ink);
  color: var(--sheet);
  width: fit-content;
  max-width: min(94vw, 520px);
  padding: 5px 6px 5px 16px;
  display: flex;
  gap: 10px;
  align-items: center;
  box-shadow: var(--shadow);
  border-radius: 12px;
  z-index: 6;
  button { width: var(--tool); flex-shrink: 0; outline-color: currentColor; &:hover { background: var(--soft); } }
}
.live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 720px) {
  .component { padding-inline: 13px; grid-template-rows: 60px minmax(0, 1fr) auto; min-height: 568px; }
  .panels { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) clamp(215px, 42dvh, 354px); gap: 8px; }
}
@media (max-width: 376px) { .component { padding-inline: 9px; } }
@media (max-width: 720px) and (max-height: 660px) {
  .panels:has(:global(.cm-search)) { grid-template-rows: minmax(0, 1fr) max(180px, 33dvh); }
}
@media (max-height: 660px) {
  .component { grid-template-rows: 50px minmax(0, 1fr) auto; }
}
</style>
