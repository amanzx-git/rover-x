import { assignedBay, bridge, crossing, crossingClosed, driving, type Point } from '../config/game.js'
import type { RoverState } from './drive.js'

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
export const stopped = (rover: RoverState) => Math.abs(rover.speed) < 0.18

export function insideAssignedBay(rover: RoverState) {
  const angle = angleDelta(0, rover.heading)
  const sin = Math.abs(Math.sin(angle))
  const cos = Math.abs(Math.cos(angle))
  const halfWidth = 0.96 * cos + 1.11 * sin
  const halfDepth = 0.96 * sin + 1.11 * cos
  return Math.abs(rover.x - assignedBay.x) + halfWidth <= assignedBay.width / 2 &&
    Math.abs(rover.z - assignedBay.z) + halfDepth <= assignedBay.depth / 2 &&
    sin < 0.18 && stopped(rover)
}

export function redCrossingBlocks(from: Point, next: Point, time: number) {
  if (!crossingClosed(time)) return false
  const inCrossing = (point: Point) => point.x > crossing.left - 0.8 && point.x < crossing.right + 0.8 &&
    Math.abs(point.z - crossing.z) < 2.15
  return !inCrossing(from) && inCrossing(next)
}

export function bridgeBlocks(next: RoverState, open: boolean) {
  const inChannel = next.x > bridge.start - 0.75 && next.x < bridge.end + 0.75
  return inChannel && (!open || Math.abs(next.z - bridge.z) > bridge.width / 2 - 1.25)
}

export function driveTo(rover: RoverState, point: Point, delta: number, speedLimit = 9, finalHeading?: number): RoverState {
  const remaining = distance(rover, point)
  const targetHeading = remaining > 0.08 ? Math.atan2(point.x - rover.x, rover.z - point.z) : finalHeading ?? rover.heading
  const turn = angleDelta(rover.heading, targetHeading)
  const heading = rover.heading + Math.max(-2.6 * delta, Math.min(2.6 * delta, turn))
  const targetSpeed = remaining > 0.08 && Math.abs(turn) < 0.8 ? Math.min(speedLimit, Math.sqrt(22 * remaining)) : 0
  const speed = rover.speed + Math.max(-16 * delta, Math.min(11 * delta, targetSpeed - rover.speed))
  const travel = Math.min(remaining, Math.max(0, speed * delta))
  return {
    x: remaining ? rover.x + (point.x - rover.x) / remaining * travel : rover.x,
    z: remaining ? rover.z + (point.z - rover.z) / remaining * travel : rover.z,
    heading, speed: remaining > 0.08 ? speed : 0,
    wheelAngle: (rover.wheelAngle - travel / driving.wheelRadius) % (Math.PI * 2),
  }
}
