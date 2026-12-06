export const challenges = {
  circuit: {
    title: 'Repair the lamp circuit', subject: 'Electric circuits',
    objective: 'Drag a wire across the break to close the loop. You can also select the wire, then tap the gap.',
    options: ['Wire', 'Insulator'], solution: [0], hint: 'A wire conducts electricity across the gap.',
  },
  gears: {
    title: 'Turn the output gear', subject: 'Mechanical reasoning',
    objective: 'Gear A spins clockwise. Choose the direction for gear C.',
    options: ['↺ Counterclockwise', '↻ Clockwise'], solution: [1], hint: 'Each pair of touching gears reverses direction.',
  },
  pattern: {
    title: 'Finish the tile pattern', subject: 'Visual patterns',
    objective: 'Choose the next tile in the repeating pattern.',
    options: ['●', '▲', '■'], solution: [2], hint: 'The repeating unit is circle, triangle, square.',
  },
  memory: {
    title: 'Repeat the signal sequence', subject: 'Memory',
    objective: 'Watch four signal tiles light up, then tap them in the same order.',
    options: ['●', '▲', '■', '◆'], solution: [2, 0, 3, 1], hint: 'Watch the sequence again and remember the shapes in order.',
  },
  lever: {
    title: 'Balance the beam', subject: 'Force and balance',
    objective: 'Move the lighter load until the beam sits level.',
    options: ['1', '2', '3', '4'], solution: [2], hint: 'A lighter load needs to sit farther from the pivot.',
  },
  shapes: {
    title: 'Build a square', subject: 'Shape arrangement',
    objective: 'Rotate the loose triangle to fill the other half of the square.',
    options: [], solution: [2], hint: 'Rotate until the diagonal edges touch without overlap.',
  },
  route: {
    title: 'Plan a route to the flag', subject: 'Route planning',
    objective: 'Queue four direction blocks to reach the flag. Stay off the blocked tiles.',
    options: ['↑', '→', '↓', '←'], solution: [1, 1, 0, 0], hint: 'Follow the clear tiles along the bottom and up the right edge.',
  },
  cargo: {
    title: 'Identify the mystery cargo', subject: 'Object identification',
    objective: 'Match the two circular ends and the curved side shown in the clues.',
    options: ['Cube', 'Cone', 'Cylinder'], solution: [2], hint: 'Look for two matching flat circles.',
  },
} as const

export type ChallengeKind = keyof typeof challenges

export const puzzles = [
  { id: 'circuit', x: -33, z: 10, steps: ['circuit'], subject: 'Electric circuits', reward: 'The blue cargo block is the correct load.', color: '#76aaa4' },
  { id: 'gears', x: -31, z: -6, steps: ['gears'], subject: 'Mechanical reasoning', reward: 'The timing route is unlocked.', color: '#c9a06d' },
  { id: 'speed', x: -19, z: -15, steps: ['pattern', 'memory'], subject: 'Patterns and memory', reward: 'Virtual charge restored by up to 25 points.', color: '#85a28a' },
  { id: 'balance', x: -12, z: -23, steps: ['lever', 'shapes'], subject: 'Balance and spatial reasoning', reward: 'The railway logic station is open.', color: '#c6a67d' },
  { id: 'logic', x: -1, z: -13, steps: ['route'], subject: 'Route planning', reward: 'The autonomous route is open. Wait for a green signal and a clear track.', color: '#bc867d' },
  { id: 'objects', x: 8, z: 20, steps: ['cargo'], subject: 'Object identification', reward: 'The virtual ball-toss QR is unlocked.', color: '#999bca' },
] as const satisfies readonly { id: string; x: number; z: number; steps: readonly ChallengeKind[]; subject: string; reward: string; color: string }[]
