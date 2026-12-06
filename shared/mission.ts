import type { GameState } from '../src/state/missionState.js'
import type { Aim } from '../src/gameplay/ballToss.js'
import type { Observation, RuleAction, Sample } from '../src/gameplay/training.js'
import type { Team } from './lobby.js'

export const missionFields = [
  'checkpoint', 'savedUntil', 'scoreNotices', 'respawns', 'completedAt', 'health', 'energy',
  'score', 'progress', 'charging', 'near', 'bridgeReady', 'branch', 'railWaiting', 'autoIndex',
  'autoNotice', 'interaction', 'hits', 'hitTimes', 'ball', 'damageUntil', 'rules', 'samples', 'model',
] as const satisfies readonly (keyof GameState)[]

export type MissionView = Pick<GameState, typeof missionFields[number]>
export type MissionUpdate = { code: string; elapsed: number; state: Partial<MissionView> }
export type MissionAction =
  | { type: 'scan' | 'continue' | 'train' }
  | { type: 'answer'; index: number; step: number; choice: readonly number[] }
  | { type: 'fire'; aim: Aim }
  | { type: 'capture'; sample: Sample }
  | { type: 'rule'; observation: Observation; action?: RuleAction }
export type MissionCommand = { token: string; sequence: number; action: MissionAction }
export type Standing = Team & {
  id: string
  teamNumber: number
  score: number
  health: number
  energy: number
  connected: boolean
  progress: number
  respawns: number
  completedAt: number | null
}
