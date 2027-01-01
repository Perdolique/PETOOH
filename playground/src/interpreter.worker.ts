import { compile, Execution } from './execution'
import type { Request, Reply } from './protocol'

let program: ReturnType<typeof compile>
let execution: Execution | undefined
let run = 0
let speed = 0
let intro = false
let due = 0
let lastUpdate = 0
let waiting = false
let timer: ReturnType<typeof setTimeout> | undefined
const channel = new MessageChannel()
let queued = false

function send(reply: Reply) {
  self.postMessage(reply)
}

function publish(current: Execution) {
  const frame = current.frame()
  send({ type: 'frame', id: run, frame })
  waiting = frame.status === 'running'
  lastUpdate = performance.now()
}

function tick() {
  const current = execution
  if (!current || current.status !== 'running') return
  const now = performance.now()
  const introRate = current.written ? 650 : 3600
  const rate = intro ? introRate : speed
  if (rate) {
    const interval = 1000 / rate
    const intervals = (now - due) / interval
    const elapsed = Math.floor(intervals)
    const available = Math.max(0, elapsed + 1)
    const count = Math.min(256, available)
    current.advance(count)
    due += count * interval
  } else {
    const until = now + 5
    do {
      current.advance(2048)
    } while (current.status === 'running' && performance.now() < until)
  }
  if (current.status !== 'running') {
    publish(current)
    return
  }
  if (!waiting && now - lastUpdate >= 15) publish(current)
  if (rate) {
    const remaining = due - performance.now()
    const delay = Math.max(8, remaining)
    timer = setTimeout(tick, delay)
  } else if (!queued) {
    queued = true
    channel.port2.postMessage(null)
  }
}

channel.port1.onmessage = () => {
  queued = false
  if (!intro && !speed) tick()
}

function startClock(next: number, animate = false) {
  clearTimeout(timer)
  due = performance.now()
  lastUpdate = animate || next ? -Infinity : due
  intro = animate
  speed = next
  tick()
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  switch (data.type) {
    case 'load':
      clearTimeout(timer)
      execution = undefined
      program = compile(data.source)
      send({ type: 'analysis', id: data.id, analysis: program.analysis })
      break
    case 'run':
      if (!program.machine) return
      if (data.input) execution = new Execution(program.machine, data.input)
      if (!execution) return
      run = data.id
      waiting = false
      execution.breakpoints = new Set(data.points)
      execution.begin(data.action, data.target)
      startClock(data.speed, data.intro)
      break
    case 'speed':
      if (execution?.status === 'running') startClock(data.speed)
      break
    case 'points':
      if (execution) execution.breakpoints = new Set(data.points)
      break
    case 'pause':
      if (execution?.status === 'running') {
        clearTimeout(timer)
        execution.status = 'paused'
        publish(execution)
      }
      break
    case 'stop':
      clearTimeout(timer)
      execution = undefined
      break
    case 'ack':
      if (run === data.id) waiting = false
      break
  }
}
