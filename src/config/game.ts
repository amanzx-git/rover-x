export const field = { width: 100, depth: 66, radius: 0.65, barrierInset: 0.48, edgeMargin: 1.8 }
export const driving = { forwardSpeed: 8, reverseSpeed: 4, acceleration: 11, braking: 17, steering: 1.95, wheelRadius: 0.37 }
export const spawn = { x: -33, z: 26, heading: 0, speed: 0, wheelAngle: 0 }
export type Point = { x: number; z: number }

export const teams = [
  { name: 'Circuit Foxes', school: 'Cedar Grove Academy', region: 'Bengaluru', color: '#35c5b2', score: 0, progress: 0 },
  { name: 'Copper Kites', school: 'Riverstone Public School', region: 'Hyderabad', color: '#e28459', score: 520, progress: 4 },
  { name: 'Gear Geckos', school: 'Maple Ridge School', region: 'Pune', color: '#6d8ded', score: 410, progress: 3 },
  { name: 'Binary Terns', school: 'Coastal Fern Academy', region: 'Kerala', color: '#a18bea', score: 350, progress: 3 },
  { name: 'Relay Owls', school: 'Willow Fields School', region: 'Chennai', color: '#dab451', score: 245, progress: 2 },
  { name: 'Pixel Lynx', school: 'Juniper Vale School', region: 'Mysuru', color: '#e48bac', score: 185, progress: 1 },
]
export const teamColors = ['#35c5b2', '#6d8ded', '#e28459', '#a18bea', '#dab451']

export const stations = {
  autonomous: { x: -4, z: -21, color: '#c4b6d3', label: 'Autonomous entry', number: 'A', width: 5.8, depth: 4.7 },
  cargo: { x: 23, z: 6, color: '#e4bc85', label: 'Cargo pickup', number: 'C', width: 8, depth: 6 },
  delivery: { x: 43, z: 12, color: '#ddad99', label: 'Cargo reactor', number: 'D', width: 6, depth: 4 },
  charge: { x: 15, z: 20, color: '#a6c8aa', label: 'Charge & repair', number: '+', width: 6, depth: 4 },
  target: { x: 1, z: 14, color: '#b4bad4', label: 'Ball toss', number: 'T', width: 6, depth: 4.5 },
  parking: { x: 43, z: 3, color: '#a9c6c5', label: 'Precision parking', number: 'P', width: 10.5, depth: 5 },
  finish: { x: 43, z: -9, color: '#e2c894', label: 'Mission finish', number: 'F', width: 7, depth: 4.5 },
}
export const assignedBay = { x: stations.parking.x, z: stations.parking.z, width: 3.05, depth: 4.2 }
export const bridge = { start: 29, end: 37, z: 12, width: 7, approach: { x: 26, z: 12 }, exit: { x: 39, z: 12 } }
export const autoBranch = { x: 8, z: -20 }
export const autoRoute = [
  { x: -4, z: -28, observation: 'Green signal' },
  { x: 8, z: -28, observation: 'Left-turn sign' },
  { x: 15, z: -20, observation: 'Checkpoint' },
  { x: 15, z: -6, observation: 'Checkpoint' },
  { x: 15, z: 3, observation: 'Green signal' },
  { x: 15, z: 9, observation: 'Checkpoint' },
] as const
export const railWaypoint = 4
export const cargoBlocks = [
  { x: 20.8, z: 6, name: 'Red', color: '#b75244' },
  { x: 23, z: 6, name: 'Blue', color: '#416eac' },
  { x: 25.2, z: 6, name: 'Green', color: '#578654' },
]
export const crossing = { x: 15, z: -1.7, left: 8, right: 28, period: 16, redFor: 6.6 }
export function crossingPhase(time: number) { return ((time % crossing.period) + crossing.period) % crossing.period }
export function crossingClosed(time: number) { return crossingPhase(time) < crossing.redFor }
export const checkpointSign = (point: Point) => ({ x: point.x + 1.95, z: point.z - 0.75 })
