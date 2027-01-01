<template>
  <dialog ref="panel" :class="[$style.component, { closing }]" :aria-labelledby="titleId" @cancel.prevent="close" @close="closed">
    <div :class="$style.heading">
      <h2 :id="titleId">Share program</h2>
      <button type="button" aria-label="Close" @click="close"><Icon name="close" /></button>
    </div>
    <p>Anyone with this link can read the code. Opening it replaces their draft.</p>
    <label :class="$style.option">
      <input v-model="withInput" type="checkbox" :disabled="cannotInclude">Include input
    </label>
    <p v-if="cannotInclude">Finish the HEX input to include it.</p>
    <input ref="link" :class="$style.url" aria-label="Program link" readonly :value="address" @focus="select">
    <div :class="$style.bottom">
      <span role="status">{{ feedback }}</span>
      <button type="button" class="primary" :disabled="cannotCopy" @click="copy">
        <Icon name="link" />Copy link
      </button>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watchEffect } from 'vue'
import type { Draft } from './draft'
import Icon from './Icon.vue'
import { makeFragment } from './share'

interface Props { draft: Draft }
const { draft } = defineProps<Props>()
const titleId = useId()
const panel = useTemplateRef('panel')
const link = useTemplateRef('link')
const withInput = ref(false)
const opened = ref(false)
const closing = ref(false)
const address = ref('')
const feedback = ref('')
const cannotInclude = computed(() => draft.unfinished !== undefined)
const cannotCopy = computed(() => !address.value)

watchEffect(async onCleanup => {
  if (!opened.value) return
  let active = true
  onCleanup(() => { active = false })
  address.value = ''
  feedback.value = 'Preparing link…'
  const input = withInput.value ? draft.input : undefined
  try {
    const hash = await makeFragment(draft.code, input)
    if (!active) return
    address.value = location.origin + location.pathname + hash
    feedback.value = ''
  } catch (error) {
    if (!active) return
    console.error(error)
    feedback.value = 'Could not create the link. Try downloading the file.'
  }
})

function open() {
  withInput.value = false
  opened.value = true
  panel.value?.showModal()
}

async function close() {
  const box = panel.value
  if (!box?.open || closing.value) return
  closing.value = true
  await nextTick()
  const leaving = box.getAnimations().map(animation => animation.finished)
  await Promise.allSettled(leaving)
  box.close()
}

function closed() {
  opened.value = false
  closing.value = false
  address.value = ''
}

function select() {
  link.value?.select()
}

async function copy() {
  const url = address.value
  try {
    await navigator.clipboard.writeText(url)
    if (address.value === url) feedback.value = 'Link copied'
  } catch (error) {
    if (address.value !== url) return
    console.error(error)
    link.value?.focus()
    select()
    feedback.value = 'Copy the selected link.'
  }
}

defineExpose({ open })
</script>

<style module>
.component {
  border: 0;
  color: var(--ink);
  background: var(--sheet);
  border-radius: var(--edge);
  width: min(382px, 94vw);
  box-shadow: var(--shadow);
  padding: 14px 22px 22px;
  &::backdrop { background: #10101566; }
  @media (prefers-reduced-motion: no-preference) {
    transition: opacity var(--feedback), transform var(--reveal);
    &::backdrop { transition: opacity var(--reveal); }
    &:global(.closing) {
      pointer-events: none;
      opacity: 0;
      transform: translateY(6px) scale(.985);
      &::backdrop { opacity: 0; }
    }
    @starting-style {
      &[open] { opacity: 0; transform: translateY(6px) scale(.985); }
      &[open]::backdrop { opacity: 0; }
    }
  }
  p { color: var(--soft); line-height: 1.5; margin: 6px 0; }
}
.heading, .bottom { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.heading {
  h2 { font-size: 18px; }
  button { width: var(--tool); margin-right: -10px; }
}
.bottom {
  margin-top: 18px;
  button { white-space: nowrap; padding-inline: 14px; }
}
.option {
  display: flex; align-items: center; gap: 8px; min-height: var(--tool); margin-block: 4px;
  input { width: 17px; height: 17px; margin: 0; }
}
.url {
  font: 13px var(--mono); color: var(--ink);
  width: 100%; padding: 11px; border: 1px solid var(--rule); border-radius: 8px;
  background: var(--paper);
}
</style>
