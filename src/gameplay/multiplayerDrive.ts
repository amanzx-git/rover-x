import { spawn } from '../config/game.js'
import { bridgeBlocks, redCrossingBlocks } from './competition.js'
import { stepRover, type DriveInput, type RoverState } from './drive.js'

export const drivingStep = 0.05
export const neutralInput: DriveInput = { throttle: 0, steering: 0 }
export const startingBay = (teamNumber: number): RoverState => ({ ...spawn, x: spawn.x + 4.1 * (teamNumber - 1) })

export function competitionStep(rover: RoverState, input: DriveInput, delta: number, elapsed: number, bridgeOpen: boolean): RoverState {
  if (delta <= 0) return rover
  const next = stepRover(rover, input, delta)
  if (redCrossingBlocks(rover, next, elapsed) || bridgeBlocks(next, bridgeOpen)) return { ...rover, speed: 0 }
  return next
}
