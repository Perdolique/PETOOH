<template>
  <div :class="$style.component" role="group" :aria-label="label">
    <button type="button" :aria-pressed="text" :disabled="invalid" @click="emit('change', false)">Text</button>
    <button type="button" :aria-pressed="hex" @click="emit('change', true)">HEX</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props { label: string; hex: boolean; invalid?: boolean }
interface Emits { (event: 'change', hex: boolean): void }
const { hex } = defineProps<Props>()
const emit = defineEmits<Emits>()
const text = computed(() => !hex)
</script>

<style module>
.component {
  display: flex;
  gap: 1px;
  margin-left: auto;
  button {
    font-size: 12px;
    min-height: 31px;
    min-width: 46px;
    border-radius: 7px;
    @media (hover: hover) {
      &[aria-pressed=false]:enabled:hover {
        color: var(--ink);
        background-color: color-mix(in srgb, var(--ground) 55%, var(--sheet));
      }
    }
    &[aria-pressed=true] {
      color: var(--ink);
      background: var(--ground);
      font-weight: 650;
    }
  }
  @media (pointer: coarse) {
    button { min-height: 40px; }
  }
}
</style>
