import { CanvasTexture, SRGBColorSpace } from 'three'
import { assignedBay, autoBranch, autoRoute, bridge, cargoBlocks, crossing, field, spawn, stations, teams, type Point } from '../config/game'
import { startingBay } from '../gameplay/multiplayerDrive'
import { puzzles } from '../config/puzzles'

export function makeFieldTexture(competition: boolean) {
  const resolution = 40
  const canvas = document.createElement('canvas')
  canvas.width = field.width * resolution
  canvas.height = field.depth * resolution
  const ctx = canvas.getContext('2d')!
  ctx.scale(resolution, resolution)
  ctx.translate(field.width / 2, field.depth / 2)
  ctx.fillStyle = '#e6decb'
  ctx.fillRect(-field.width / 2, -field.depth / 2, field.width, field.depth)
  ctx.strokeStyle = '#d8cdb8'
  ctx.lineWidth = 0.025
  for (let x = -field.width / 2 + 1; x < field.width / 2; x++) {
    ctx.beginPath(); ctx.moveTo(x, -field.depth / 2); ctx.lineTo(x, field.depth / 2); ctx.stroke()
  }
  for (let z = -field.depth / 2 + 1; z < field.depth / 2; z++) {
    ctx.beginPath(); ctx.moveTo(-field.width / 2, z); ctx.lineTo(field.width / 2, z); ctx.stroke()
  }

  function path(points: readonly Point[], roadColor = '#a5aea2') {
    const trace = () => {
      ctx.beginPath()
      points.forEach(({ x, z }, index) => index ? ctx.lineTo(x, z) : ctx.moveTo(x, z))
      ctx.stroke()
    }
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#f7f0db'; ctx.lineWidth = 7.0; trace()
    ctx.strokeStyle = roadColor; ctx.lineWidth = 6.72; trace()
    ctx.strokeStyle = '#f7f0db'; ctx.lineWidth = 0.075
    ctx.setLineDash([0.65, 0.52]); trace(); ctx.setLineDash([])
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]
      const b = points[i]
      if (Math.hypot(b.x - a.x, b.z - a.z) < 5) continue
      ctx.save()
      ctx.translate(a.x + (b.x - a.x) * 0.5, a.z + (b.z - a.z) * 0.5)
      ctx.rotate(Math.atan2(b.z - a.z, b.x - a.x))
      ctx.fillStyle = '#f7f0db'
      ctx.beginPath(); ctx.moveTo(-0.65, -0.12); ctx.lineTo(0, -0.12)
      ctx.lineTo(0, -0.33); ctx.lineTo(0.65, 0); ctx.lineTo(0, 0.33)
      ctx.lineTo(0, 0.12); ctx.lineTo(-0.65, 0.12); ctx.fill()
      ctx.restore()
    }
  }

  path([spawn, puzzles[0], puzzles[1], puzzles[2], puzzles[3], puzzles[4], stations.autonomous])
  path([{ x: -15, z: 21 }, { x: -33, z: 21 }, { x: -20, z: 7 }, puzzles[2]])
  path([{ x: -20, z: 7 }, { x: -7, z: 5 }, puzzles[4]])
  path([stations.autonomous, ...autoRoute], '#a69bb4')
  path([autoRoute[1], autoBranch, autoRoute[2]], '#a69bb4')
  path([autoRoute[5], stations.cargo, stations.charge, puzzles[5], stations.target, bridge.approach, bridge.exit, stations.delivery, stations.parking, stations.finish])
  path([{ x: -20, z: 7 }, { x: -9, z: 15 }, stations.target])
  ctx.fillStyle = '#789391'
  ctx.fillRect(bridge.start, -field.depth / 2, bridge.end - bridge.start, field.depth)
  ctx.fillStyle = '#697f7a'
  for (let z = -31; z < 33; z += 2) ctx.fillRect(bridge.start + 1, z, 6, 0.028)

  function label(value: string, x: number, z: number, size = 0.48, color = '#344b42') {
    ctx.font = 'bold ' + size + 'px Arial'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(value, x, z)
  }

  function zone(point: Point, width: number, depth: number, color: string) {
    const x = point.x - width / 2
    const z = point.z - depth / 2
    ctx.fillStyle = color
    ctx.fillRect(x, z, width, depth)
    ctx.strokeStyle = '#fff7df'
    ctx.lineWidth = 0.085
    ctx.strokeRect(x + 0.1, z + 0.1, width - 0.2, depth - 0.2)
  }

  for (const station of Object.values(stations)) {
    zone(station, station.width, station.depth, station.color)
    label(station.label.toUpperCase(), station.x, station.z - station.depth / 2 + 0.44)
  }
  for (const [i, puzzle] of puzzles.entries()) {
    zone(puzzle, 4.5, 2.9, puzzle.color)
    label('QR 0' + (i + 1), puzzle.x, puzzle.z + 0.95)
  }
  for (let i = 0; i < (competition ? 8 : teams.length); i++) {
    const bay = startingBay(i + 1)
    zone(bay, 3.35, 3.65, competition ? '#b5ccbf' : teams[i].color)
    label('TEAM 0' + (i + 1), bay.x, bay.z + 0.65)
    if (!competition) label(teams[i].school, bay.x, bay.z + 1.25, 0.25)
  }
  for (const i of [-1, 0, 1]) {
    const x = assignedBay.x + i * 3.25
    zone({ x, z: assignedBay.z }, assignedBay.width, assignedBay.depth, i === 0 ? '#719d97' : '#b5ccbf')
    label('0' + (i + 2), x, assignedBay.z + 1.63)
  }
  for (const block of cargoBlocks) label(block.name.toUpperCase(), block.x, block.z + 1.05)
  for (const side of [-1, 1]) label('STOP', crossing.x, crossing.z + side * 2.5)
  label('MANUAL DRIVING', -29, 17, 0.63)
  label('AUTONOMOUS EXIT', 15, 10.8, 0.51)
  label('FINISH ISLAND', 43, -16, 0.89)
  label('BRIDGE APPROACH', 25, 13.5, 0.39)
  label('ROVER X', -16, 14, 1.3)
  label('INTERSCHOOL STEM CHAMPIONSHIP', -16, 15.2, 0.37)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
