<template>
  <section :class="$style.component" aria-label="Memory">
    <div :class="$style.bar">
      <h2>Memory</h2>
      <span>{{ label }}</span>
    </div>
    <div :class="$style.cells">
      <div v-for="cell in cells" :key="cell.index" :class="[$style.cell, cell.state]"
           :aria-current="cell.active" :aria-label="cell.description" role="group">
        <span :class="$style.index">{{ cell.index }}</span>
        <span :class="$style.value">{{ cell.byte }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Frame } from './execution'

interface Props { frame?: Frame }
const { frame } = defineProps<Props>()
const pointer = computed(() => frame?.pointer ?? 0)
const label = computed(() => {
  const pos = pointer.value
  const byte = frame ? frame.cells[pos - frame.start] : 0
  const before = frame?.previous === undefined ? '' : frame.previous + ' → '
  return `Cell ${pos} · ${before}${byte}`
})
const cells = computed(() => {
  const start = frame?.start ?? 0
  const offset = pointer.value - start
  const mobile = offset < 8 ? 0 : 4
  return Array.from({ length: 12 }, (_, slot) => {
    const index = start + slot
    const active = index === pointer.value
    const changed = active && frame?.previous !== undefined
    const outside = slot < mobile || slot >= mobile + 8
    const byte = frame?.cells[slot] ?? 0
    const prefix = active ? 'Current cell ' : 'Cell '
    const action = changed ? ', changed to ' : ', '
    const description = prefix + index + action + byte
    return { index, byte, active, description, state: { active, changed, outside } }
  })
})
</script>

<style module>
.component { margin-top: 3px; }
.bar {
  color: var(--soft); font-size: 13px;
  padding-inline: 2px; height: 45px;
  display: flex; align-items: center; justify-content: space-between;
}
.cells { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 4px; }
.cell {
  display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 5px;
  height: 62px; background: var(--sheet); border-radius: 9px; position: relative;
  font: 500 17px/1.25 var(--mono); letter-spacing: 0;
  @media (prefers-reduced-motion: no-preference) {
    transition: background-color var(--feedback);
  }
  &:global(.active) {
    background: var(--beam);
    &::before {
      content: '';
      position: absolute;
      top: -3px;
      border: 5px solid transparent;
      border-top: 7px solid var(--cue);
    }
  }
}
.index {
  color: var(--soft);
  font: 500 12px/1.2 var(--body);
  font-variant-numeric: tabular-nums;
  .cell:global(.active) & { color: var(--cue); font-weight: 760; }
}
.value {
  font-weight: 550;
  .cell:global(.changed) & { color: var(--cue); text-decoration: underline 2px; text-underline-offset: 3px; }
}
@media (max-width: 720px) {
  .bar { height: 39px; font-size: 12px; }
  .cells { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 3px; }
  .cell {
    height: 58px; border-radius: 7px; font-size: 16px;
    &:global(.outside) { display: none; }
  }
  .index { font-size: clamp(10px, 2.8vw, 12px); letter-spacing: -.025em; }
}
@media (max-height: 660px) {
  .bar { height: 31px; }
  .cell { height: 46px; gap: 1px; }
}
</style>
