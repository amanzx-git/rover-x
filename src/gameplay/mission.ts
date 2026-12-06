import { assignedBay, bridge, cargoBlocks, crossing, stations, type Point } from '../config/game.js'
import { puzzles } from '../config/puzzles.js'

export interface Progress {
  checkpoints: number
  autonomous: boolean
  crossed: boolean
  cargo: 'empty' | 'carrying' | 'delivered'
  charged: boolean
  targetDone: boolean
  bridged: boolean
  parked: boolean
  finished: boolean
}

export const initialProgress: Progress = {
  checkpoints: 0, autonomous: false, crossed: false, cargo: 'empty',
  charged: false, targetDone: false, bridged: false, parked: false, finished: false,
}

type Goal = { id: string; point: Point; text: string; checkpoint?: number }
export const railApproach = { x: crossing.x, z: crossing.z - 4 }
export const railExit = { x: crossing.x, z: crossing.z + 4 }

function checkpoint(index: number): Goal {
  return { id: puzzles[index].id, point: puzzles[index], text: 'Scan checkpoint ' + (index + 1) + ' · ' + puzzles[index].subject, checkpoint: index }
}

export function missionGoal(p: Progress): Goal {
  if (p.checkpoints < 5) return checkpoint(p.checkpoints)
  if (!p.autonomous) return { id: 'autonomous', point: stations.autonomous, text: 'Enter the autonomous route and cross the railway' }
  if (p.cargo === 'empty') return { id: 'cargo', point: cargoBlocks[1], text: 'Collect the blue cargo block' }
  if (!p.charged) return { id: 'charge', point: stations.charge, text: 'Park at the charge and repair station' }
  if (p.checkpoints < puzzles.length) return checkpoint(5)
  if (!p.targetDone) return { id: 'target', point: stations.target, text: 'Scan the ball-toss QR' }
  if (!p.bridged) return { id: 'bridge', point: bridge.approach, text: 'Cross the bridge to the finish island' }
  if (p.cargo === 'carrying') return { id: 'delivery', point: stations.delivery, text: 'Deliver the blue cargo to the reactor' }
  if (!p.parked) return { id: 'parking', point: assignedBay, text: 'Park straight and stationary in bay 02' }
  return { id: 'finish', point: stations.finish, text: p.finished ? 'Mission complete' : 'Drive to the finish platform' }
}

export function missionPercent(p: Progress) {
  return Math.round(100 * (p.checkpoints + Number(p.autonomous) + Number(p.crossed) +
    Number(p.cargo !== 'empty') + Number(p.cargo === 'delivered') + Number(p.charged) +
    Number(p.targetDone) + Number(p.bridged) + Number(p.parked) + Number(p.finished)) / (puzzles.length + 9))
}
