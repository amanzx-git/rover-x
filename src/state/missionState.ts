import { createStore } from 'zustand/vanilla'
import { autoBranch, autoRoute, bridge, checkpointSign, crossing, crossingClosed, field, railWaypoint, spawn, stations, teamColors, type Point } from '../config/game.js'
import { advanceBall, initialAim, toss, type Aim, type Ball } from '../gameplay/ballToss.js'
import { scoring } from '../config/scoring.js'
import { challenges, puzzles } from '../config/puzzles.js'
import { angleDelta, bridgeBlocks, distance, driveTo, insideAssignedBay, redCrossingBlocks, stopped } from '../gameplay/competition.js'
import { stepRover, type DriveInput, type RoverState } from '../gameplay/drive.js'
import { initialProgress, missionGoal, railApproach, type Progress } from '../gameplay/mission.js'
import { recognize, type Observation, type RuleAction, type Sample } from '../gameplay/training.js'

export const drivingViews = ['follow', 'overview', 'close', 'onboard'] as const
export type DrivingView = typeof drivingViews[number]
type Panel = 'training' | 'leaderboard' | 'broadcast' | null
export type Interaction = { type: 'disabled' | 'showcase' | 'scan' | 'puzzle' | 'reward' | 'reveal' | 'target' | 'victory'; index?: number; until?: number; step?: number }

type SavedCheckpoint = { id: number | 'target'; pose: Pick<RoverState, 'x' | 'z' | 'heading'> }
type ScoreNotice = { id: number; delta: number; label: string; until: number }

export interface GameState {
  respawns: number
  completedAt: number | null
  checkpoint: SavedCheckpoint | null
  discovered: SavedCheckpoint['id'][]
  savedUntil: number
  scoreNotices: ScoreNotice[]
  collected: boolean
  puzzleStep: number
  rover: RoverState
  health: number
  energy: number
  score: number
  progress: Progress
  teamColor: string
  clock: number
  damageUntil: number
  chargeTime: number
  charging: boolean
  near: boolean
  bridgeReady: boolean
  branch: boolean
  railWaiting: boolean
  autoIndex: number
  autoApplied: number
  autoHold: number
  autoNotice: string
  view: DrivingView
  panel: Panel
  interaction: Interaction | null
  hits: number[]
  hitTimes: number[]
  aim: Aim
  ball: Ball | null
  guided: boolean
  paused: boolean
  samples: Sample[]
  model: Sample[]
  rules: Partial<Record<Observation, RuleAction>>
  reset: () => void
  deplete: (meter: 'health' | 'energy') => void
  setView: (view: DrivingView) => void
  setTeamColor: (color: string) => void
  setPanel: (panel: Panel) => void
  interact: () => void
  answer: (choice: readonly number[]) => boolean
  continueMission: () => void
  setAim: (aim: Aim) => void
  fire: () => void
  startGuide: () => void
  pauseGuide: () => void
  stopGuide: () => void
  skipGuide: () => void
  capture: (sample: Sample) => void
  train: () => void
  setRule: (observation: Observation, action?: RuleAction) => void
  advance: (input: DriveInput, dt: number, serverClock?: number) => void
}

const fresh = {
  respawns: 0, completedAt: null,
  checkpoint: null, discovered: [] as SavedCheckpoint['id'][], savedUntil: 0,
  scoreNotices: [] as ScoreNotice[], collected: false, puzzleStep: 0,
  rover: spawn, health: 100, energy: 76, score: 0, progress: initialProgress,
  clock: 0, damageUntil: 0, charging: false, chargeTime: 0, near: false,
  bridgeReady: false, branch: false, railWaiting: false, autoIndex: -1, autoApplied: -1, autoHold: 0, autoNotice: '',
  interaction: null, hits: [] as number[], hitTimes: [] as number[], aim: initialAim, ball: null, guided: false, paused: false,
}

function scoreChange(state: Pick<GameState, 'score' | 'clock' | 'scoreNotices'>, amount: number, label: string) {
  const score = Math.max(0, state.score + amount)
  const notice = {
    id: (state.scoreNotices.at(-1)?.id ?? 0) + 1,
    delta: score - state.score, label, until: state.clock + 2.4,
  }
  return { score, scoreNotices: [...state.scoreNotices.slice(-3), notice] }
}

function activate(s: GameState, index: number | undefined, clock: number): Partial<GameState> {
  const id = index ?? 'target'
  const point = index === undefined ? stations.target : puzzles[index]
  const first = !s.discovered.includes(id)
  return {
    clock,
    checkpoint: { id, pose: { x: point.x, z: point.z, heading: s.rover.heading } },
    savedUntil: clock + 2.1,
    discovered: first ? [...s.discovered, id] : s.discovered,
    ...(first ? scoreChange({ ...s, clock }, scoring.discovery, 'Checkpoint discovered') : {}),
    interaction: index === undefined ? { type: 'target' } : { type: 'puzzle', index, step: s.puzzleStep },
  }
}

function disable(s: GameState, clock: number): Partial<GameState> {
  return {
    clock, paused: false, panel: null, near: false, charging: false, chargeTime: 0, ball: null, savedUntil: 0,
    rover: { ...s.rover, speed: 0 }, damageUntil: clock + 1.3,
    interaction: { type: 'disabled', until: clock + 1.25 },
  }
}

function respawn(s: GameState, clock: number, start: RoverState): Partial<GameState> {
  return {
    clock, respawns: s.respawns + 1, rover: { ...start, ...s.checkpoint?.pose }, health: 100, energy: 75, damageUntil: 0,
    autoIndex: -1, autoApplied: -1, autoHold: 0, autoNotice: '', branch: false, railWaiting: false,
    bridgeReady: false, interaction: null,
    progress: s.progress.cargo === 'carrying' ? { ...s.progress, cargo: 'empty' } : s.progress,
    ...scoreChange({ ...s, clock }, scoring.respawn, 'Rover respawned'),
  }
}

function reward(state: GameState, index: number): Partial<GameState> {
  return {
    puzzleStep: 0,
    progress: { ...state.progress, checkpoints: index + 1 },
    energy: index === 2 ? Math.min(100, state.energy + 25) : state.energy,
    interaction: { type: 'reward', index },
    near: false,
  }
}

export function cameraFocus(state: GameState): Point | undefined {
  if (state.interaction?.type === 'scan' || state.interaction?.type === 'puzzle' || state.interaction?.type === 'reward') {
    return checkpointSign(state.interaction.index === undefined ? stations.target : puzzles[state.interaction.index])
  }
  if (state.interaction?.type === 'target') return stations.target
  if (state.interaction?.type === 'reveal' || state.interaction?.type === 'victory') return missionGoal(state.progress).point
}

export function routePoint(state: GameState): Point {
  if (state.autoIndex >= 0) return state.branch ? autoBranch : autoRoute[state.autoIndex]
  const goal = missionGoal(state.progress)
  return bridgeDestination(state, goal) ?? goal.point
}

function bridgeDestination(state: Pick<GameState, 'rover' | 'bridgeReady' | 'progress'>, goal: ReturnType<typeof missionGoal>) {
  if (goal.id === 'bridge' || (state.progress.bridged && state.rover.x < bridge.exit.x - 0.15 && ['delivery', 'parking', 'finish'].includes(goal.id))) {
    return state.bridgeReady ? bridge.exit : bridge.approach
  }
}

function targetHit(s: GameState, id: number): Partial<GameState> {
  const hits = [...s.hits, id]
  const hitTimes = [...s.hitTimes]
  hitTimes[id] = s.clock
  const points = scoreChange(s, scoring.target, 'Target hit')
  if (hits.length < 3) return { hits, hitTimes, ...points }
  return {
    hits, hitTimes, ...points,
    progress: { ...s.progress, targetDone: true },
    interaction: { type: 'target', until: s.clock + 1.15 },
  }
}

export function createMission({
  start = spawn, clearDriveInput = () => {}, authoritative = false,
}: { start?: RoverState; clearDriveInput?: () => void; authoritative?: boolean } = {}) {
  return createStore<GameState>((set, get) => ({
    ...fresh, rover: start, panel: null, view: 'follow', teamColor: teamColors[0], samples: [], model: [], rules: {},
    reset: () => set({ ...fresh, rover: start, panel: null }),
    deplete: (meter) => set((s) => {
      if (!s.guided || s.interaction?.type === 'disabled' || s.progress.finished) return s
      clearDriveInput()
      return { ...disable(s, s.clock), [meter]: 0 }
    }),
    setView: (view) => set({ view }),
    setTeamColor: (teamColor) => set({ teamColor }),
    setPanel: (panel) => set((s) => s.interaction?.type === 'disabled' ? s : { panel, rover: { ...s.rover, speed: 0 } }),
    interact: () => set((s) => {
      const goal = missionGoal(s.progress)
      if (!s.near || s.interaction || s.panel || s.paused) return s
      if ((goal.checkpoint === undefined && goal.id !== 'target') || distance(s.rover, checkpointSign(goal.point)) >= 2.6) return s
      clearDriveInput()
      return { rover: { ...s.rover, speed: 0 }, interaction: { type: 'scan', index: goal.checkpoint, until: s.clock + 1.35 }, near: false }
    }),
    answer: (choice) => {
      const state = get()
      const { interaction } = state
      if (interaction?.type !== 'puzzle' || interaction.index === undefined || state.paused || state.panel) return false
      const { index, step = 0 } = interaction
      const stages = puzzles[index].steps
      const solution = challenges[stages[step]].solution
      const correct = choice.length === solution.length && solution.every((value, i) => value === choice[i])
      const points = scoreChange(state, correct ? scoring.correct : scoring.incorrect, correct ? 'Correct answer' : 'Incorrect answer')
      if (!correct) set(points)
      else if (step + 1 < stages.length) set({ ...points, puzzleStep: step + 1, interaction: { ...interaction, step: step + 1 } })
      else set({ ...points, ...reward(state, index) })
      return correct
    },
    continueMission: () => set((s) => {
      if (s.interaction?.type === 'reward') return { interaction: { type: 'reveal', until: s.clock + 1.65 } }
      if (s.interaction?.type === 'victory') return { interaction: null, guided: false, paused: false, panel: 'leaderboard' }
      return s
    }),
    setAim: (aim) => set({ aim }),
    fire: () => set((s) => s.interaction?.type === 'target' && s.discovered.includes('target') && !s.paused && !s.panel && !s.ball && !s.progress.targetDone
      ? { ball: toss(s.aim) } : s),
    startGuide: () => set((s) => ({ panel: null, guided: true, paused: false,
      interaction: !s.checkpoint && distance(s.rover, spawn) < 0.4 && !s.interaction ? { type: 'showcase', until: s.clock + 2.8 } : s.interaction })),
    pauseGuide: () => set((s) => ({ paused: s.interaction?.type === 'disabled' ? false : !s.paused, rover: { ...s.rover, speed: 0 } })),
    stopGuide: () => set((s) => ({
      guided: false, paused: false,
      rover: { ...s.rover, speed: 0 },
    })),
    skipGuide: () => {
      const s = get()
      if (!s.guided) return
      const i = s.interaction
      if (s.paused) set({ paused: false })
      if (i?.type === 'showcase' || i?.type === 'reveal') { set({ interaction: null }); return }
      if (i?.type === 'disabled') return
      if (i?.type === 'scan') return
      if (i?.type === 'puzzle') {
        get().answer(challenges[puzzles[i.index!].steps[i.step ?? 0]].solution)
        return
      }
      if (i?.type === 'reward' || i?.type === 'victory') { s.continueMission(); return }
      if (i?.type === 'target') {
        for (const id of [0, 1, 2]) if (!get().hits.includes(id)) set(targetHit(get(), id))
        set({ ball: null, interaction: { type: 'reveal', until: s.clock + 1.4 } })
        return
      }
      const goal = missionGoal(s.progress)
      if (s.autoIndex >= 0) {
        const autoIndex = s.progress.crossed ? autoRoute.length - 1 : railWaypoint
        const point = s.progress.crossed ? autoRoute[autoIndex] : railApproach
        set({ rover: { ...s.rover, x: point.x, z: point.z, speed: 0 }, autoIndex, branch: false, autoApplied: -1 })
        return
      }
      set({
        rover: { ...s.rover, x: goal.point.x, z: goal.point.z, speed: 0, heading: 0 },
        near: goal.checkpoint !== undefined || goal.id === 'target',
      })
      if (goal.checkpoint !== undefined || goal.id === 'target') get().interact()
    },
    capture: (sample) => set((s) => ({ samples: [...s.samples.slice(-39), sample] })),
    train: () => set((s) => ({ model: [...s.samples] })),
    setRule: (observation, action) => set((s) => ({ rules: { ...s.rules, [observation]: action } })),
    advance: (input, dt, serverClock) => {
      const s = get()
      const delta = Math.min(dt, 0.05)
      let clock = serverClock ?? s.clock + delta
      if (authoritative && s.progress.finished) return
      if (s.interaction?.type === 'disabled') {
        if (clock >= s.interaction.until!) {
          clearDriveInput()
          set(respawn(s, clock, start))
        } else set({ clock })
        return
      }
      if (s.health <= 0 || s.energy <= 0) {
        clearDriveInput()
        set(disable(s, clock))
        return
      }
      if (s.paused || s.panel) return
      if (s.interaction) {
        const current = s.interaction
        if (current.type === 'target' && s.ball) {
          const result = advanceBall(s.ball, s.hits, delta)
          set({ clock, ball: result.ball, ...(result.hit >= 0 ? targetHit({ ...s, clock }, result.hit) : {}) })
          return
        }
        if (current.until !== undefined && clock >= current.until) {
          if (current.type === 'victory') s.continueMission()
          else if (current.type === 'scan') set(activate(s, current.index, clock))
          else {
            clearDriveInput()
            set({ clock, interaction: current.type === 'target' ? { type: 'reveal', until: clock + 1.4 } : null })
          }
        } else set({ clock })
        return
      }

      const progress = { ...s.progress }
      const goal = missionGoal(progress)
      let { autoIndex, autoApplied, autoHold, autoNotice, branch, bridgeReady, health, energy, damageUntil, collected } = s
      let points = { score: s.score, scoreNotices: s.scoreNotices }
      const award = (amount: number, label: string) => { points = scoreChange({ ...points, clock }, amount, label) }
      let rover = s.rover
      let interaction: Interaction | null = null
      let completedAt = s.completedAt
      let charging = false
      let chargeTime = 0
      let blocked = false

      if (goal.id === 'autonomous' && autoIndex < 0 && distance(rover, goal.point) < 1.45) {
        autoIndex = 0
        autoApplied = -1
      }
      if (autoIndex >= 0 && health > 0 && energy > 0) {
        const onTrackApproach = autoIndex === railWaypoint
        if (autoApplied !== autoIndex) {
          if (onTrackApproach && s.guided) clock = Math.ceil(clock / crossing.period) * crossing.period
          const observation = onTrackApproach && crossingClosed(clock) ? 'Red signal' : autoRoute[autoIndex].observation
          const label = recognize(s.model, observation) ?? (authoritative ? observation : undefined)
          const action = label && s.rules[label]
          autoNotice = action ? label + ' detected ? ' + action : observation + ' ? waypoint route'
          autoHold = clock + (action === 'Stop' || action === 'Wait' ? 1.45 : 0.2)
          const splitLabel = recognize(s.model, 'Left-turn sign') ?? (authoritative ? 'Left-turn sign' : undefined)
          branch = autoIndex === 2 && Boolean(splitLabel && s.rules[splitLabel] === 'Turn right')
          if (branch) autoNotice = splitLabel + ' ? alternate lane'
          autoApplied = autoIndex
        }
        const observation = autoRoute[autoIndex].observation
        const label = recognize(s.model, observation) ?? (authoritative ? observation : undefined)
        const action = label && s.rules[label]
        const waypoint = branch ? autoBranch : autoRoute[autoIndex]
        const turn = action === 'Turn left' ? -Math.PI / 2 : action === 'Turn right' ? Math.PI / 2 : undefined
        const next = clock < autoHold ? { ...rover, speed: 0 }
          : driveTo(rover, waypoint, delta, action === 'Move forward' ? 8 : 7.4, onTrackApproach ? undefined : turn)
        blocked = redCrossingBlocks(rover, next, clock)
        rover = blocked ? { ...rover, speed: 0 } : next
        if (onTrackApproach && !progress.crossed && rover.z >= crossing.z + 2.2) {
          progress.crossed = true
          award(scoring.crossing, 'Railway crossed')
        }
        if (distance(rover, waypoint) < 0.1 && stopped(rover) &&
          (turn === undefined || onTrackApproach || Math.abs(angleDelta(rover.heading, turn)) < 0.08)) {
          if (branch) branch = false
          else autoIndex++
          if (autoIndex === autoRoute.length) {
            autoIndex = -1
            progress.autonomous = true
            award(scoring.autonomous, 'Autonomous route complete')
          }
        }
      } else if (health > 0 && energy > 0) {
        if (bridgeDestination(s, goal) && distance(rover, bridge.approach) < (progress.bridged ? 0.4 : 2.8)) bridgeReady = true
        const destination = bridgeDestination({ ...s, bridgeReady }, goal) ?? goal.point
        const next = s.guided && !progress.finished
          ? driveTo(rover, destination, delta, 10, goal.id === 'parking' ? 0 : undefined)
          : stepRover(rover, input, delta)
        const bridgeClosed = bridgeBlocks(next, progress.targetDone)
        blocked = redCrossingBlocks(rover, next, clock)
        rover = blocked || bridgeClosed ? { ...rover, speed: 0 } : next

        const atWall = Math.abs(rover.x) >= field.width / 2 - field.edgeMargin - 0.01 ||
          Math.abs(rover.z) >= field.depth / 2 - field.edgeMargin - 0.01
        if (atWall && Math.abs(next.speed) > 4 && clock > damageUntil && distance(s.rover, rover) < Math.abs(next.speed) * delta * 0.75) {
          health = Math.max(0, health - 15)
          award(scoring.collision, 'Collision')
          damageUntil = clock + 1.25
          rover = { ...rover, speed: 0 }
        }
      } else rover = { ...rover, speed: 0 }

      energy = Math.max(0, energy - distance(s.rover, rover) * 0.18)
      if (health <= 0 || energy <= 0) {
        clearDriveInput()
        set({ ...points, progress, health, energy, ...disable({ ...s, rover }, clock) })
        return
      }
      if (goal.id === 'bridge' && bridgeReady && rover.x >= bridge.exit.x - 0.15) {
        progress.bridged = true
        award(scoring.bridge, 'Bridge crossed')
      }
      charging = distance(rover, stations.charge) < 1.75 && stopped(rover)
      if (charging) {
        chargeTime = s.chargeTime + delta
        energy = Math.min(100, energy + 27 * delta)
        health = Math.min(100, health + 20 * delta)
        if (goal.id === 'charge' && chargeTime >= 2.1) {
          progress.charged = true
          award(scoring.charge, 'Charge complete')
        }
      }
      const range = distance(rover, goal.point)
      if (goal.id === 'cargo' && range < 1.35) {
        progress.cargo = 'carrying'
        if (!collected) award(scoring.pickup, 'Cargo collected')
        collected = true
      }
      if (goal.id === 'delivery' && range < 1.55) { progress.cargo = 'delivered'; award(scoring.delivery, 'Cargo delivered') }
      if (goal.id === 'parking' && insideAssignedBay(rover) && (!s.guided || Math.abs(angleDelta(rover.heading, 0)) < 0.09)) {
        progress.parked = true
        award(scoring.parking, 'Precision parking')
        interaction = { type: 'reveal', until: clock + 1.55 }
      }
      if (goal.id === 'finish' && !progress.finished && range < 1.4) {
        progress.finished = true
        completedAt = clock
        award(scoring.finish, 'Mission complete')
        rover = { ...rover, speed: 0 }
        interaction = { type: 'victory', until: s.guided ? clock + 4.5 : undefined }
      }
      const near = (goal.checkpoint !== undefined || goal.id === 'target') && distance(rover, checkpointSign(goal.point)) < 2.6
      const railWaiting = blocked || (crossingClosed(clock) && Math.abs(rover.z - crossing.z) < 3.5 &&
        rover.x > crossing.left && rover.x < crossing.right)
      set({
        rover, clock, energy, health, completedAt, ...points, collected, damageUntil, charging, chargeTime, near, bridgeReady, railWaiting,
        autoIndex, autoApplied, autoHold, autoNotice, branch, interaction,
        progress: Object.keys(progress).some((key) => progress[key as keyof Progress] !== s.progress[key as keyof Progress]) ? progress : s.progress,
      })
      if (s.guided && near && range < 0.38 && stopped(rover)) get().interact()
    },
  }))

}
