import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { outputLimit } from './execution'
import type { Action, Analysis, Frame, Status } from './execution'
import type { Reply, Request } from './protocol'
import { pointIndices, validPoints } from './positions'
import type { Breakpoints } from './positions'
import type { Draft } from './draft'
import type { ShallowRef } from 'vue'

type Phase = Status | 'ready' | 'checking' | 'syntax' | 'failed'
interface Options { target?: number; animate?: boolean }

export function useInterpreter(draft: ShallowRef<Draft>) {
  const phase = ref<Phase>('checking')
  const analysis = shallowRef<Analysis>()
  const snapshot = shallowRef<Frame>()
  const points = shallowRef<Breakpoints>(new Map())
  const speed = ref(0)
  const output = shallowRef(new Uint8Array())
  const buffer = new Uint8Array(outputLimit)
  let revision = 0
  let run = 0
  let intro = false
  let parsing = false
  let animateIntro = false
  let worker = createWorker()

  const running = computed(() => phase.value === 'running')
  const full = computed(() => phase.value === 'full')
  const blocked = computed(() => {
    return draft.value.unfinished !== undefined || !analysis.value || !!analysis.value.problem || phase.value === 'failed'
  })
  const pc = computed(() => {
    if (phase.value === 'done') return -1
    return snapshot.value?.pc ?? -1
  })

  onBeforeUnmount(() => worker.terminate())

  function createWorker() {
    const thread = new Worker(new URL('./interpreter.worker.ts', import.meta.url), { type: 'module' })
    thread.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (thread !== worker) return
      if (data.type === 'analysis') {
        parsing = false
        if (data.id !== revision) return parseLatest()
        const program = data.analysis
        analysis.value = program
        points.value = validPoints(program.ranges, points.value, draft.value.code, program.problem?.offset)
        phase.value = program.problem ? 'syntax' : 'ready'
        if (intro) execute('run', { animate: animateIntro })
        intro = false
        return
      }
      if (data.id !== run) return
      const frame = data.frame
      if (frame.output.length) {
        const offset = output.value.length
        buffer.set(frame.output, offset)
        output.value = buffer.subarray(0, offset + frame.output.length)
      }
      snapshot.value = frame
      phase.value = frame.status
      if (frame.status === 'running') send({ type: 'ack', id: run })
    }
    thread.onerror = event => {
      if (thread !== worker) return
      console.error(event.error ?? event.message)
      parsing = false
      phase.value = 'failed'
      thread.terminate()
    }
    return thread
  }

  function send(message: Request) {
    worker.postMessage(message)
  }

  function clearScreen() {
    snapshot.value = undefined
    output.value = new Uint8Array()
  }

  function parseLatest() {
    parsing = true
    send({ type: 'load', id: revision, source: draft.value.code })
  }

  function load(autoplay = false) {
    if (phase.value === 'failed') worker = createWorker()
    run++
    revision++
    intro = autoplay
    animateIntro = autoplay && !matchMedia('(prefers-reduced-motion: reduce)').matches
    clearScreen()
    phase.value = 'checking'
    analysis.value = undefined
    if (!parsing) parseLatest()
  }

  function stop() {
    if (phase.value === 'failed') {
      load()
      return
    }
    intro = false
    run++
    clearScreen()
    send({ type: 'stop' })
    if (analysis.value) phase.value = analysis.value.problem ? 'syntax' : 'ready'
  }

  function execute(action: Action, { target, animate }: Options = {}) {
    const program = analysis.value
    if (!program || blocked.value || running.value) return
    if (full.value && action !== 'continue') return
    const fresh = !snapshot.value || phase.value === 'done' || phase.value === 'error'
    const input = fresh ? draft.value.input : undefined
    if (fresh) clearScreen()
    if (action === 'continue') output.value = new Uint8Array()
    const active = pointIndices(program.ranges, points.value)
    phase.value = 'running'
    run++
    send({ type: 'run', id: run, action, input, speed: speed.value, points: active, target, intro: animate })
  }

  function toggle() {
    if (running.value) send({ type: 'pause' })
    else execute('run')
  }

  function changeSpeed(value: number) {
    animateIntro = false
    speed.value = value
    send({ type: 'speed', speed: value })
  }

  function changePoints(next: Breakpoints) {
    points.value = next
    if (analysis.value) {
      const active = pointIndices(analysis.value.ranges, next)
      send({ type: 'points', points: active })
    }
  }

  return {
    phase, snapshot, output, points, analysis, running, blocked, pc, speed, full,
    execute, load, stop, toggle, changeSpeed, changePoints,
  }
}
