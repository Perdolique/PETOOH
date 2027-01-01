<template>
  <section :class="$style.component" aria-label="Input">
    <div :class="$style.row">
      <h2><label :for="id">Input</label></h2>
      <span>{{ amount }}</span>
      <Format label="Input format" :hex="draft.hex" :invalid="invalid" @change="emit('mode', $event)" />
    </div>
    <textarea :id="id" :key="historyId" v-model="raw" :class="$style.field" rows="1" :placeholder="example"
              spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"
              :aria-invalid="invalid" :aria-describedby="description" @beforeinput="beforeEdit"
              @input="edit" @keydown="historyKey" @compositionstart="beforeEdit" @compositionend="endComposition"></textarea>
    <p v-if="invalid" :id="errorId" :class="$style.error" role="alert">{{ problem }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { Draft } from './draft'
import { count, fromHex, normalise, TextHistory, toHex, toText } from './bytes'
import type { Selection } from './bytes'
import Format from './Format.vue'

interface Props { draft: Draft; read?: number }
interface Emits { feed: [bytes: Draft['input'], unfinished?: string]; mode: [hex: boolean] }
const { draft, read } = defineProps<Props>()
const emit = defineEmits<Emits>()
const id = useId()
const errorId = useId()
const raw = ref(display())
const historyId = ref(0)
let useByteHistory = false
let latest: Draft['input'] | undefined
let selection: Selection | undefined
let edits = new TextHistory()

const invalid = computed(() => draft.unfinished !== undefined)
const problem = computed(() => {
  const text = draft.unfinished ?? ''
  const invalidAt = text.search(/[^\da-f\s]/iu)
  if (invalidAt >= 0) return `Invalid HEX digit at character ${invalidAt + 1}.`
  const digits = text.replace(/\s/gu, '')
  const byte = Math.ceil(digits.length / 2)
  return `Byte ${byte} needs a second HEX digit.`
})
const description = computed(() => invalid.value ? errorId : undefined)
const example = computed(() => draft.hex ? '4B 41' : 'Type here…')
const amount = computed(() => {
  if (invalid.value) return 'Incomplete'
  const total = count(draft.input.length, 'byte')
  if (read === undefined || !draft.input.length) return total
  const used = read.toLocaleString('en-GB')
  if (draft.input.length >= 10000) {
    const available = draft.input.length.toLocaleString('en-GB')
    return `${used} / ${available}`
  }
  return `${used} / ${total} read`
})

watch([() => draft.input, () => draft.hex, () => draft.unfinished], ([bytes, hex], [, previous]) => {
  if (latest !== bytes || previous !== hex) {
    selection = undefined
    historyId.value++
    useByteHistory = false
    edits = new TextHistory()
    raw.value = display()
  }
  latest = undefined
})

function display() {
  if (draft.unfinished !== undefined) return draft.unfinished
  if (draft.hex) return toHex(draft.input, ' ')
  const text = toText(draft.input)
  return normalise(text)
}

function beforeEdit(event: Event) {
  if (draft.hex || (event instanceof InputEvent && event.isComposing)) return
  const field = event.target as HTMLTextAreaElement
  if (useByteHistory && event instanceof InputEvent && event.cancelable) {
    if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
      event.preventDefault()
      restore(field, event.inputType === 'historyUndo')
      return
    }
  }
  let from = field.selectionStart
  let to = field.selectionEnd
  if (from === to && event instanceof InputEvent) {
    if (from && event.inputType.endsWith('Backward')) from--
    if (to < field.value.length && event.inputType.endsWith('Forward')) to++
  }
  selection = { from, to }
}

function historyKey(event: KeyboardEvent) {
  if (!useByteHistory || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return
  const key = event.key.toLowerCase()
  if (key !== 'z' && key !== 'y') return
  event.preventDefault()
  const undo = key === 'z' && !event.shiftKey
  restore(event.target as HTMLTextAreaElement, undo)
}

function restore(field: HTMLTextAreaElement, undo: boolean) {
  const change = edits.step(draft.input, undo)
  if (!change) return
  selection = undefined
  latest = change.result
  const prefix = latest.subarray(0, change.offset)
  const decoded = toText(prefix)
  const caret = normalise(decoded).length
  const full = toText(latest)
  const text = normalise(full)
  updateField(field, text, caret)
  emit('feed', latest)
}

function updateField(field: HTMLTextAreaElement, text: string, caret: number) {
  // Assigning a joined character clears the browser's undo stack.
  useByteHistory = true
  if (/[\uDC00-\uDFFF]/u.test(text[caret])) caret++
  raw.value = text
  field.value = text
  field.setSelectionRange(caret, caret)
}

function edit(event: Event) {
  if (event instanceof InputEvent && event.isComposing) return
  const field = event.target as HTMLTextAreaElement
  const value = field.value
  const type = event instanceof InputEvent ? event.inputType : undefined
  const bytes = draft.hex ? fromHex(value) : edits.edit(draft.input, value, selection, type)
  if (!draft.hex && bytes) {
    const decoded = toText(bytes)
    const text = normalise(decoded)
    if (text !== value) updateField(field, text, field.selectionStart)
  }
  selection = undefined
  latest = bytes ?? new Uint8Array()
  const unfinished = bytes ? undefined : value
  emit('feed', latest, unfinished)
}

function endComposition(event: CompositionEvent) {
  if (raw.value !== (event.target as HTMLTextAreaElement).value) edit(event)
}
</script>

<style module>
.component { border-top: 1px solid var(--rule); padding: 3px var(--inset) 10px; }
.row { display: flex; align-items: center; gap: 10px; color: var(--soft); font-size: 13px; }
.field {
  display: block;
  min-width: 0;
  width: 100%;
  resize: none;
  padding: 2px 0;
  background: transparent;
  color: var(--ink);
  font: 15px/1.5 var(--mono);
  border: none;
  &:focus, &:not(:placeholder-shown) { field-sizing: content; min-height: 1.5em; max-height: 11dvh; }
  &::placeholder { color: var(--soft); }
}
.error { margin: 4px 0; color: var(--cue); font-size: 12px; }
@media (max-width: 720px) {
  .component { padding: 0 var(--inset) 6px; }
  .row { font-size: 12px; gap: 7px; }
  .field { font-size: 16px; }
}
@media (max-width: 720px) and (max-height: 720px) {
  .field:focus, .field:not(:placeholder-shown) { max-height: 28px; }
}
</style>
