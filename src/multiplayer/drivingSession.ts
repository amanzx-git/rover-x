import type { DriveCommand, DrivingFrame, RoverMode, NetworkRover } from '../../shared/lobby'
import { driving } from '../config/game'
import { angleDelta } from '../gameplay/competition'
import type { DriveInput, RoverState } from '../gameplay/drive'
import { game } from '../state/game'
import { competitionStep, drivingStep, startingBay } from '../gameplay/multiplayerDrive'

type Pose = Omit<RoverState, 'wheelAngle'>

function blend(from: Pose, to: Pose, amount: number): Pose {
  return {
    x: from.x + (to.x - from.x) * amount,
    z: from.z + (to.z - from.z) * amount,
    heading: from.heading + angleDelta(from.heading, to.heading) * amount,
    speed: from.speed + (to.speed - from.speed) * amount,
  }
}

function animateWheels(from: RoverState, to: Pose): RoverState {
  const distance = Math.hypot(to.x - from.x, to.z - from.z)
  return { ...to, wheelAngle: (from.wheelAngle - distance * Math.sign(to.speed || from.speed) / driving.wheelRadius) % (Math.PI * 2) }
}

export class DrivingSession {
  private latest?: DrivingFrame
  private incoming = new Map<string, NetworkRover>()
  private previous = new Map<string, NetworkRover>()
  private receipt = performance.now()
  private frameSpan = drivingStep
  private pending: DriveCommand[] = []
  private sequence = 0
  private frozenTime?: number
  private remainder = 0
  private predicted: RoverState
  private displayed: RoverState

  constructor(
    readonly playerId: string,
    teamNumber: number,
    private readonly token: string,
    private readonly send: (command: DriveCommand) => void,
  ) {
    this.displayed = this.predicted = startingBay(teamNumber)
  }

  get isFrozen() { return this.frozenTime !== undefined }

  get initialPose() { return this.displayed }

  get elapsed() { return this.frozenTime ?? ((this.latest?.elapsed ?? 0) + (performance.now() - this.receipt) / 1000) }

  setClock(time: number | undefined) {
    if (this.frozenTime === time) return
    this.frozenTime = time
    this.remainder = 0
    this.pending = []
    if (time !== undefined) this.predicted = { ...this.predicted, speed: 0 }
  }

  get hasSignal() { return performance.now() - this.receipt < 600 }

  receive(frame: DrivingFrame) {
    if (this.latest && frame.elapsed < this.latest.elapsed) return
    if (this.latest) this.frameSpan = Math.min(0.15, Math.max(drivingStep, frame.elapsed - this.latest.elapsed))
    const first = !this.latest
    this.previous = this.incoming
    this.incoming = new Map(frame.rovers.map((rover) => [rover.playerId, rover]))
    this.receipt = performance.now()
    this.latest = frame
    const local = this.incoming.get(this.playerId)
    if (!local) return
    const state = game.getState()
    const locked = this.frozenTime !== undefined || state.interaction !== null || state.autoIndex >= 0 || state.progress.finished
    const respawned = local.respawns !== (this.previous.get(this.playerId)?.respawns ?? 0)
    this.pending = locked || respawned ? [] : this.pending.filter((command) => command.sequence > local.ack)
    this.predicted = { x: local.x, z: local.z, heading: local.heading, speed: local.speed, wheelAngle: 0 }
    if (first || respawned) this.displayed = this.predicted
    this.pending.forEach((command, index) => {
      this.predicted = competitionStep(this.predicted, command, drivingStep, frame.elapsed + (index + 1) * drivingStep, state.progress.targetDone)
    })
  }

  advance(input: DriveInput, delta: number): RoverState {
    const state = game.getState()
    const locked = this.frozenTime !== undefined || state.interaction !== null || state.autoIndex >= 0 || state.progress.finished
    if (locked) {
      this.pending = []
      this.remainder = 0
      this.displayed = animateWheels(this.displayed, blend(this.displayed, this.predicted, 1 - Math.exp(-28 * delta)))
      return this.displayed
    }
    this.remainder += Math.min(delta, drivingStep)
    if (this.remainder >= drivingStep) {
      this.remainder %= drivingStep
      const command = { ...input, sequence: ++this.sequence, token: this.token }
      this.send(command)
      if (this.hasSignal) {
        this.pending = [...this.pending.slice(-11), command]
        this.predicted = competitionStep(this.predicted, input, drivingStep, this.elapsed, state.progress.targetDone)
      } else this.pending = []
    }
    const target = this.hasSignal
      ? competitionStep(this.predicted, input, this.remainder, this.elapsed, state.progress.targetDone)
      : { ...(this.incoming.get(this.playerId) ?? this.displayed), speed: 0 }
    this.displayed = animateWheels(this.displayed, blend(this.displayed, target, 1 - Math.exp(-28 * delta)))
    return this.displayed
  }

  observe(playerId: string) {
    const next = this.incoming.get(playerId)
    if (!next) return
    const previous = this.previous.get(playerId)
    const respawned = Boolean(previous && previous.respawns !== next.respawns)
    const fraction = Math.min(1, (performance.now() - this.receipt) / (this.frameSpan * 1000))
    const frozen = this.frozenTime !== undefined
    const pose = frozen ? next : blend(respawned ? next : previous ?? next, next, fraction)
    return { pose, respawned, frozen, mode: next.mode, carrying: next.carrying }
  }

  remote(playerId: string, from: RoverState): { rover: RoverState; mode: RoverMode; carrying: boolean } {
    const observed = this.observe(playerId)
    if (!observed) return { rover: from, mode: 'stopped', carrying: false }
    const { pose, respawned, frozen, mode, carrying } = observed
    return {
      rover: frozen ? { ...pose, wheelAngle: from.wheelAngle }
        : respawned ? { ...pose, wheelAngle: 0 } : animateWheels(from, this.hasSignal ? pose : { ...pose, speed: 0 }),
      mode: (frozen || this.hasSignal) ? mode : 'stopped',
      carrying,
    }
  }

  get mode(): RoverMode {
    return (this.hasSignal || this.frozenTime !== undefined) ? this.incoming.get(this.playerId)?.mode ?? 'stopped' : 'stopped'
  }
}
