<template>
  <footer :class="$style.component">
    <button ref="run" type="button" :class="$style.run" class="primary" :disabled="disabled" @click="emit('toggle')">
      <Icon :name="icon" />{{ label }}
    </button>
    <button ref="step" type="button" :class="$style.step" :disabled="disabled" :aria-disabled="stepDisabled" @click="singleStep">
      <Icon name="step" />Step
    </button>
    <button ref="stop" type="button" :class="$style.stop" :aria-label="stopLabel" :title="stopLabel"
            :disabled="idle" @click="emit('stop')">
      <Icon :name="stopIcon" />
    </button>
    <label :class="$style.speed">
      <Icon name="gauge" />
      <select aria-label="Commands per second" :value="speed" @change="change">
        <option v-for="item in options" :key="item.value" :value="item.value">{{ item.text }}</option>
      </select>
      <Icon name="down" />
    </label>
  </footer>
</template>

<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import Icon from './Icon.vue'

interface Props { phase: string; blocked: boolean; speed: number }
interface Emits { toggle: []; step: []; stop: []; speed: [value: number] }
const { phase, blocked } = defineProps<Props>()
const emit = defineEmits<Emits>()
const run = useTemplateRef('run')
const step = useTemplateRef('step')
const stop = useTemplateRef('stop')
const options = [1, 2, 5, 10, 25, 100, 1000, 0].map(value => {
  const text = value ? value + '/s' : 'Max'
  return { value, text }
})

const idle = computed(() => ['ready', 'checking', 'syntax'].includes(phase))
const finished = computed(() => ['done', 'error', 'failed'].includes(phase))
const disabled = computed(() => blocked || phase === 'full')
const stepDisabled = computed(() => disabled.value || phase === 'running')
const stopLabel = computed(() => finished.value ? 'Reset' : 'Stop')
const stopIcon = computed(() => finished.value ? 'reset' : 'stop')
const icon = computed(() => phase === 'running' ? 'pause' : 'play')
const label = computed(() => {
  if (phase === 'running') return 'Pause'
  if (idle.value || finished.value) return 'Run'
  return 'Resume'
})

watch(idle, stopped => {
  if (stopped && document.activeElement === stop.value) focusRun()
})

function singleStep() {
  if (!stepDisabled.value) emit('step')
}

function hasActionFocus() {
  return document.activeElement === run.value || document.activeElement === step.value
}

function focusRun() {
  run.value?.focus()
}

function change(event: Event) {
  const select = event.target as HTMLSelectElement
  const rate = Number(select.value)
  emit('speed', rate)
}

defineExpose({ focusRun, hasActionFocus })
</script>

<style module>
.component {
  display: flex;
  gap: 8px;
  min-height: 76px;
  align-items: center;
  button { font-weight: 620; border-radius: 10px; }
}
.run { width: 116px; }
.step {
  background: var(--ground);
  padding-inline: 16px;
  @media (hover: hover) {
    &[aria-disabled=false]:hover { background: var(--rule); }
  }
}
.stop { width: var(--tool); color: var(--soft); }
.speed {
  position: relative;
  display: flex;
  gap: 7px;
  align-items: center;
  margin-left: auto;
  svg:first-child { color: var(--soft); }
  svg:last-child { position: absolute; right: 3px; width: 15px; pointer-events: none; }
  select {
    appearance: none;
    min-height: var(--tool);
    padding: 0 23px 0 5px;
    min-width: 69px;
    color: var(--ink);
    font-weight: 600;
    background: transparent;
    border-radius: 8px;
    border: 0;
    cursor: pointer;
    @media (hover: hover) {
      &:hover { background: var(--ground); }
    }
  }
  option { color: var(--ink); background: var(--sheet); }
}
@media (max-width: 720px) {
  .component { min-height: 67px; gap: 5px; }
  .component button { gap: 5px; }
  .run { width: 104px; }
  .step { padding-inline: 11px; }
  .speed { gap: 3px; select { font-size: 16px; } }
}
@media (max-width: 376px) {
  .component { gap: 3px; }
  .component button { font-size: 13px; }
  .run { width: 94px; }
  .step { padding-inline: 8px; }
  .speed svg:first-child { display: none; }
}
@media (max-height: 660px) { .component { min-height: 54px; } }
</style>
