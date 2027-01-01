<template>
  <svg :class="$style.component" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" :fill="fill" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const paths = {
  down: 'M6 9l6 6 6-6',
  book: 'M3 4.5q5-2 9 1.2 4-3.2 9-1.2v15q-5-2-9 1-4-3-9-1Zm9 1.2v14.8',
  play: 'M5 4.8q0-2.8 2.5-1.4l13 7.2q2.2 1.4 0 2.8l-13 7.2Q5 24 5 19Z',
  pause: 'M6 5h3v14H6zM15 5h3v14h-3z',
  step: 'm4 5 11 7-11 7Zm15 0v14',
  reset: 'M3 10a9 9 0 1 1 2.8 8M3 4v6h6',
  stop: 'M6 5h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  more: 'M3 12a1.2 1.2 0 1 1 2.4 0 1.2 1.2 0 1 1-2.4 0m7.8 0a1.2 1.2 0 1 1 2.4 0 1.2 1.2 0 1 1-2.4 0m7.8 0a1.2 1.2 0 1 1 2.4 0 1.2 1.2 0 1 1-2.4 0',
  gauge: 'M4.1 18a9 9 0 1 1 15.8 0M12 14l4.6-5M10.8 14a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0',
  point: 'M5.5 12a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0Z',
  target: 'm3 6 10 6-10 6ZM16 4h6m-3 0v16m-3 0h6',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  open: 'M3 18V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v1M3 19l3-8h16l-3 8a2 2 0 0 1-2 1H5q-2 0-2-1',
  link: 'M10 13.5a4.5 4.5 0 0 0 6 .5l4-4a4.3 4.3 0 0 0-6-6l-2 2M14 10.5a4.5 4.5 0 0 0-6-.5l-4 4a4.3 4.3 0 0 0 6 6l2-2',
  check: 'm4 12 5 5L20 6',
  close: 'M6 6l12 12M6 18 18 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
}

interface Props { name: keyof typeof paths }
const { name } = defineProps<Props>()
const fill = computed(() => ['play', 'pause', 'stop', 'more'].includes(name) ? 'currentColor' : 'none')
</script>

<style module>
.component { width: 18px; height: 18px; flex: none; display: block; }
</style>
