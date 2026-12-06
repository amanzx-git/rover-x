import type { RoverMode } from '../shared/lobby.js'
import type { MissionAction } from '../shared/mission.js'
import { challenges, puzzles } from '../src/config/puzzles.js'
import type { Aim } from '../src/gameplay/ballToss.js'
import { observations, ruleActions, type Observation, type RuleAction, type Sample } from '../src/gameplay/training.js'
import type { GameState } from '../src/state/missionState.js'

export function object(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {}
}

function within(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && min <= value && value <= max
}

function aimFrom(input: unknown): Aim | undefined {
  const { yaw, pitch, power } = object(input)
  if (within(yaw, -34, 34) && within(pitch, 8, 53) && within(power, 15, 100)) return { yaw, pitch, power }
}

function isObservation(value: unknown): value is Observation {
  return observations.some((item) => item === value)
}

export function canDrive(state: GameState) {
  return !state.interaction && state.autoIndex < 0 && !state.progress.finished
}

export function roverMode(state: GameState): RoverMode {
  if (state.progress.finished) return 'finished'
  if (state.interaction?.type === 'disabled') return 'disabled'
  if (state.clock < state.damageUntil) return 'damaged'
  if (state.clock < state.savedUntil) return 'saved'
  if (state.interaction?.type === 'scan') return 'scan'
  if (state.charging) return 'charging'
  if (state.autoIndex >= 0) return 'autonomous'
  return state.rover.speed ? 'manual' : 'stopped'
}

export function applyMissionAction(state: GameState, input: unknown): { correct?: boolean } | undefined {
  const action = object(input)
  if (state.progress.finished) return
  switch (action.type as MissionAction['type']) {
    case 'scan':
      if (!canDrive(state) || !state.near) return
      state.interact()
      return {}
    case 'continue':
      if (state.interaction?.type !== 'reward') return
      state.continueMission()
      return {}
    case 'answer': {
      const interaction = state.interaction
      if (interaction?.type !== 'puzzle' || interaction.index === undefined ||
          action.index !== interaction.index || action.step !== (interaction.step ?? 0)) return
      const kind = puzzles[interaction.index].steps[interaction.step ?? 0]
      const challenge = challenges[kind]
      const optionCount = kind === 'shapes' ? 4 : challenge.options.length
      const choice = action.choice
      if (!Array.isArray(choice) || choice.length !== challenge.solution.length ||
          !choice.every((value) => Number.isInteger(value) && within(value, 0, optionCount - 1))) return
      return { correct: state.answer(choice) }
    }
    case 'fire': {
      const aim = aimFrom(action.aim)
      if (!aim || state.interaction?.type !== 'target' || !state.discovered.includes('target') ||
          state.ball || state.progress.targetDone) return
      state.setAim(aim)
      state.fire()
      return {}
    }
    case 'capture': {
      if (!canDrive(state)) return
      const { observation, label } = object(action.sample)
      if (!isObservation(observation) || !isObservation(label)) return
      const sample: Sample = { observation, label }
      state.capture(sample)
      return {}
    }
    case 'train':
      if (!canDrive(state) || !state.samples.length) return
      state.train()
      return {}
    case 'rule': {
      if (!canDrive(state)) return
      const { observation, action: rule } = action
      if (!isObservation(observation) || (rule !== undefined && !ruleActions.some((value) => value === rule))) return
      state.setRule(observation, rule as RuleAction | undefined)
      return {}
    }
  }
}
