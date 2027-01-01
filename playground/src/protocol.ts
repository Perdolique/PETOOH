import type { Action, Analysis, Frame } from './execution'

export interface Run {
  type: 'run'
  id: number
  action: Action
  input?: Uint8Array
  points: number[]
  target?: number
  speed: number
  intro?: boolean
}

interface Load { type: 'load'; id: number; source: string }
interface Speed { type: 'speed'; speed: number }
interface Points { type: 'points'; points: number[] }
interface Control { type: 'pause' | 'stop' }
interface Ack { type: 'ack'; id: number }

export type Request = Load | Run | Speed | Points | Control | Ack

interface Parsed { type: 'analysis'; id: number; analysis: Analysis }
interface Update { type: 'frame'; id: number; frame: Frame }

export type Reply = Parsed | Update
