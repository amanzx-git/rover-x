import { stations } from '../config/game.js'

export const ballOrigin = { x: stations.target.x, y: 1.1, z: stations.target.z - 2.4 }
export const ballTargets = [
  { x: ballOrigin.x - 2.5, y: 1.35, z: ballOrigin.z - 7.5 },
  { x: ballOrigin.x, y: 1.85, z: ballOrigin.z - 9.3 },
  { x: ballOrigin.x + 2.65, y: 1.25, z: ballOrigin.z - 8.1 },
]
export type Aim = { yaw: number; pitch: number; power: number }
export const initialAim: Aim = { yaw: 0, pitch: 23, power: 60 }
export type Ball = { x: number; y: number; z: number; vx: number; vy: number; vz: number }

export function toss(aim: Aim): Ball {
  const yaw = aim.yaw * Math.PI / 180
  const pitch = aim.pitch * Math.PI / 180
  const speed = 6 + aim.power * 0.105
  return { ...ballOrigin, vx: Math.sin(yaw) * Math.cos(pitch) * speed,
    vy: Math.sin(pitch) * speed, vz: -Math.cos(yaw) * Math.cos(pitch) * speed }
}

export function advanceBall(ball: Ball, knocked: number[], dt: number) {
  const next = { ...ball, x: ball.x + ball.vx * dt, z: ball.z + ball.vz * dt,
    y: ball.y + ball.vy * dt - 5 * dt * dt, vy: ball.vy - 10 * dt }
  const hit = ballTargets.findIndex((target, i) => !knocked.includes(i) &&
    Math.hypot(next.x - target.x, next.y - target.y, next.z - target.z) <= 0.72)
  return { ball: hit >= 0 || next.y <= 0.17 || next.z < ballOrigin.z - 19 ? null : next, hit }
}
