<template>
  <section :class="$style.component" aria-label="Output">
    <div :class="$style.bar">
      <h2>Output</h2>
      <span>{{ amount }}</span>
      <Format label="Output format" :hex="hex" @change="setHex" />
    </div>
    <div :class="$style.viewport">
      <div ref="result" :class="$style.result" tabindex="0" aria-label="Program output" role="region">
        <pre :class="[$style.data, { hex, portrait: bird, large }]">{{ display }}</pre>
      </div>
    </div>
    <div v-if="large" :class="$style.pages">
      <button type="button" :aria-disabled="first" aria-label="Previous bytes" @click="back">←</button>
      <span>{{ interval }}</span>
      <button type="button" :aria-disabled="last" aria-label="Next bytes" @click="forward">→</button>
    </div>
    <div v-if="full" :class="$style.limit">
      <strong>1 MiB full</strong>
      <button ref="saveButton" type="button" @click="save"><Icon name="save" />Download</button>
      <button ref="more" type="button" class="primary" @click="emit('more')">Clear &amp; resume</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { count, download, toHex, toText } from './bytes'
import Format from './Format.vue'
import Icon from './Icon.vue'

interface Props { bytes: Uint8Array; rooster: boolean; full: boolean }
interface Emits { (event: 'more'): void }
const { bytes, rooster } = defineProps<Props>()
const emit = defineEmits<Emits>()
const hex = ref(false)
const result = useTemplateRef('result')
const saveButton = useTemplateRef('saveButton')
const more = useTemplateRef('more')
const selected = ref<number>()
const size = 8192

const amount = computed(() => count(bytes.length, 'byte'))
const large = computed(() => bytes.length > size)
const bird = computed(() => rooster && !hex.value)
const finalPage = computed(() => {
  const pages = Math.ceil(bytes.length / size)
  return Math.max(0, pages - 1)
})
const page = computed(() => selected.value ?? finalPage.value)
const first = computed(() => page.value === 0)
const last = computed(() => page.value === finalPage.value)
const start = computed(() => boundary(page.value * size))
const end = computed(() => {
  const next = (page.value + 1) * size
  return boundary(next)
})
const interval = computed(() => `${start.value + 1}–${end.value}`)
const display = computed(() => {
  const part = bytes.subarray(start.value, end.value)
  return hex.value ? toHex(part) : toText(part)
})

watch(() => bytes.length, length => {
  if (length === 0) selected.value = undefined
})

watch([display, page, last], () => {
  const node = result.value
  if (node) node.scrollTop = last.value ? node.scrollHeight : 0
}, { flush: 'post' })

function boundary(position: number) {
  if (position >= bytes.length) return bytes.length
  if (hex.value || !position || (bytes[position] & 192) !== 128) return position
  // Only move a pending UTF-8 prefix. A stray continuation can follow a complete character.
  const prefix = bytes.subarray(position - 3, position)
  const decoder = new TextDecoder()
  decoder.decode(prefix, { stream: true })
  if (!decoder.decode()) return position
  let lead = position - 1
  while ((bytes[lead] & 192) === 128) lead--
  return lead
}

function setHex(value: boolean) {
  hex.value = value
}

function back() {
  if (first.value) return
  selected.value = page.value - 1
}

function forward() {
  if (last.value) return
  const index = page.value + 1
  selected.value = index === finalPage.value ? undefined : index
}

function save() {
  download('petooh-output.bin', bytes)
}

function hasActionFocus() {
  return document.activeElement === more.value || document.activeElement === saveButton.value
}

function focusDownload() {
  saveButton.value?.focus()
}

defineExpose({ focusDownload, hasActionFocus })
</script>

<style module>
.component { display: grid; grid-template-rows: var(--header) minmax(0, 1fr) auto auto; min-height: 0; }
.bar {
  display: flex; align-items: center; color: var(--soft); padding-inline: var(--inset); gap: 10px; font-size: 13px;
}
.viewport {
  margin: 0 var(--inset) 12px;
  container-type: size;
  min-height: 0;
}
.result {
  display: grid; height: 100%; overflow: auto; overscroll-behavior: contain;
  align-items: safe center; justify-items: safe center;
  grid-template-columns: minmax(0, 1fr);
}
.data {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-width: 100%;
  font: 500 16px/1.45 var(--mono);
  font-variant-ligatures: none;
  font-kerning: none;
  letter-spacing: 0;
  &:global(.portrait) {
    width: 25ch;
    /* Leave room for descenders below the last line in system monospace fonts. */
    height: calc(12lh + .2em);
    white-space: pre;
    font: 550 clamp(10px, min(5.8cqw, 7.6cqh), 24px)/1.07 var(--mono);
  }
  &:global(.hex) { font: 500 14px/1.45 var(--mono); word-break: normal; }
  &:global(.large) { justify-self: start; font-size: 14px; }
}
.pages, .limit {
  display: flex; align-items: center; justify-content: center; gap: 8px; padding: 3px var(--inset); font-size: 13px;
  button { padding: 0 10px; min-height: 34px; }
}
.pages { color: var(--soft); font-variant-numeric: tabular-nums; }
.limit { background: var(--beam); padding-block: 6px; gap: 5px; }
@media (max-width: 720px) {
  .bar { gap: 7px; font-size: 12px; }
  .viewport { margin-bottom: 5px; }
  .data:global(.portrait) { font-size: clamp(9px, min(5.5cqw, 7.6cqh), 17px); }
  .data:global(.hex) { font-size: 13px; }
  .limit { font-size: 12px; padding-inline: 5px; button { gap: 4px; padding: 0 6px; } }
}
</style>
