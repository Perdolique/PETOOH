<template>
  <header ref="toolbar" :class="$style.component" @keydown.esc="close(true)">
    <h1 :class="$style.brand"><img src="/rooster.svg" alt="" width="32" height="32">PETOOH</h1>
    <details name="tools" :class="$style.program">
      <summary aria-label="Examples" :title="draft.name">
        <span>{{ draft.name }}</span><Icon name="down" />
      </summary>
      <div :class="$style.examples">
        <h2>Examples</h2>
        <button v-for="row in menu" :key="row.item.name" type="button" :aria-current="row.active" @click="choose(row.item)">
          {{ row.item.label }}<Icon v-if="row.active" name="check" />
        </button>
      </div>
    </details>
    <details name="tools" :class="$style.commands">
      <summary aria-label="Commands" title="Commands"><Icon name="book" /><span>Commands</span></summary>
      <div :class="$style.calls">
        <h2>Eight calls</h2>
        <button v-for="command in commands" :key="command.label" type="button" @click="insert(command.label)">
          <code>{{ command.label }}</code>{{ command.detail }}
        </button>
      </div>
    </details>
    <details name="tools" :class="$style.files">
      <summary aria-label="File and sharing" title="File and sharing"><Icon name="more" /></summary>
      <div :class="$style.actions">
        <button type="button" @click="pick"><Icon name="open" />Open file…</button>
        <button type="button" @click="save"><Icon name="save" />Download .koko</button>
        <button type="button" @click="share"><Icon name="link" />Share…</button>
        <hr>
        <button type="button" @click="find"><Icon name="search" />Find in code</button>
        <button type="button" @click="revert"><Icon name="undo" />Undo edit</button>
      </div>
    </details>
    <input ref="file" type="file" aria-label="Open .koko" accept=".koko" hidden @change="open">
    <ShareDialog ref="dialog" :draft="draft" />
  </header>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import { commands } from './commands'
import { examples } from './examples'
import type { Example } from './examples'
import type { Draft } from './draft'
import { download } from './bytes'
import Icon from './Icon.vue'
import ShareDialog from './ShareDialog.vue'

interface Props { draft: Draft }
interface Emits {
  example: [example: Example]
  insert: [call: string]
  open: [file: File]
  find: []
  revert: []
}

const { draft } = defineProps<Props>()
const emit = defineEmits<Emits>()
const toolbar = useTemplateRef('toolbar')
const file = useTemplateRef('file')
const dialog = useTemplateRef('dialog')
let menus: MutationObserver | undefined

const menu = computed(() => examples.map(item => ({
  item,
  active: item.code === draft.code,
})))

onMounted(() => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
  // The native toggle event can arrive after Tab reaches a fading menu.
  menus = new MutationObserver(records => {
    for (const { target } of records) {
      if (!(target instanceof HTMLDetailsElement)) continue
      const menu = target.querySelector('div')
      if (menu) menu.inert = !target.open
    }
  })
  if (toolbar.value) menus.observe(toolbar.value, { subtree: true, attributeFilter: ['open'] })
})

onBeforeUnmount(() => {
  menus?.disconnect()
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('focusin', outside)
})

function outside(event: Event) {
  if (event.target instanceof Node && !toolbar.value?.contains(event.target)) close()
}

function close(focus = false) {
  const section = toolbar.value?.querySelector<HTMLDetailsElement>('details[open]')
  if (!section) return
  section.open = false
  if (focus) section.querySelector('summary')?.focus()
}

function choose(item: Example) {
  close(true)
  emit('example', item)
}

function insert(call: string) {
  close()
  emit('insert', call)
}

function pick() {
  close(true)
  file.value?.click()
}

function open() {
  const picker = file.value
  const selected = picker?.files?.[0]
  if (!picker || !selected) return
  picker.value = ''
  emit('open', selected)
}

function save() {
  close(true)
  const encoder = new TextEncoder()
  const data = encoder.encode(draft.code)
  download(draft.name, data)
}

function share() {
  close(true)
  dialog.value?.open()
}

function find() {
  close()
  emit('find')
}

function revert() {
  close()
  emit('revert')
}
</script>

<style module>
.component {
  display: flex;
  align-items: center;
  gap: 4px;
  position: relative;
  z-index: 4;
  summary { padding-inline: 10px; font-weight: 550; }
  @media (prefers-reduced-motion: no-preference) {
    details::details-content { display: block; content-visibility: visible; }
  }
}
.brand {
  display: flex;
  align-items: center;
  font-size: 20px;
  letter-spacing: -.055em;
  font-weight: 840;
  gap: 7px;
  margin-right: 15px;
}
.program {
  min-width: 0;
  summary {
    max-width: 36vw;
    font: 500 14px var(--mono);
    letter-spacing: 0;
    span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    svg { width: 14px; color: var(--soft); }
  }
  @media (prefers-reduced-motion: no-preference) {
    summary svg { transition: rotate var(--reveal); }
    &[open] summary svg { rotate: 180deg; }
  }
}
.commands { margin-left: auto; }
.files summary { width: var(--tool); }
.examples, .calls, .actions {
  display: grid;
  position: absolute;
  top: calc(50% + 24px);
  right: 0;
  width: min(250px, 100%);
  padding: 8px;
  background: var(--sheet);
  border: 1px solid var(--rule);
  border-radius: 12px;
  box-shadow: var(--shadow);
  max-height: calc(100dvh - 65px);
  overflow: auto;
  h2 { margin: 8px 11px 6px; }
  button { justify-content: flex-start; text-align: left; padding: 6px 11px; gap: 12px; }
  @media (prefers-reduced-motion: no-preference) {
    visibility: hidden;
    opacity: 0;
    pointer-events: none;
    transform: translateY(-5px) scale(.99);
    transform-origin: top right;
    transition: opacity var(--feedback), transform var(--reveal), visibility 150ms;
    details[open] > & {
      visibility: visible;
      opacity: 1;
      pointer-events: auto;
      transform: none;
    }
  }
}
.examples {
  left: clamp(0px, 100% - 250px, 140px);
  right: auto;
  transform-origin: top left;
  button {
    justify-content: space-between;
    &[aria-current=true] {
      background-color: var(--beam);
      @media (hover: hover) {
        &:hover { background-color: color-mix(in srgb, var(--cue) 16%, var(--sheet)); }
      }
    }
  }
  svg { color: var(--cue); }
}
.actions {
  width: 208px;
  hr { width: 100%; border: 0; border-top: 1px solid var(--rule); }
}
.calls code { color: var(--verb); font: 600 14px var(--mono); width: 8ch; }
@media (max-width: 720px) {
  .brand { margin-right: 3px; font-size: 18px; gap: 5px; img { width: 27px; height: 27px; } }
  .program summary { max-width: 100%; font-size: 13px; padding-inline: 6px; gap: 4px; }
  .commands summary { width: var(--tool); padding: 0; span { display: none; } }
  .examples { left: 0; }
}
@media (max-width: 376px) {
  .component { gap: 0; }
  .brand { font-size: 16px; gap: 3px; img { width: 23px; height: 23px; } }
  .program summary { font-size: 12px; padding-inline: 4px; }
}
</style>
