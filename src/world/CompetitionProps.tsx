import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, SRGBColorSpace, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { ballOrigin, ballTargets } from '../gameplay/ballToss'
import { bridge, cargoBlocks, checkpointSign, crossing, crossingClosed, crossingPhase, stations } from '../config/game'
import { puzzles } from '../config/puzzles'
import { game, routePoint } from '../state/game'

export function Box({ at, size, color }: { at: [number, number, number]; size: [number, number, number]; color: string }) {
  return <mesh position={at} castShadow receiveShadow><boxGeometry args={size} /><meshStandardMaterial color={color} /></mesh>
}

export function PrintedLabel({ title, subtitle, color, width, height, qr }: {
  title: string; subtitle?: string; color: string; width: number; height: number; qr?: number
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = Math.round(512 * height / width)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fcf0d9'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = color
    ctx.fillRect(8, 8, canvas.width - 16, canvas.height - 16)
    ctx.fillStyle = '#253c33'
    ctx.textAlign = 'center'
    ctx.font = 'bold 42px Arial'
    ctx.fillText(title, 256, qr ? 62 : canvas.height * 0.53, 465)
    if (qr) {
      const unit = Math.floor((canvas.height - 110) / 23)
      const left = 256 - 10.5 * unit
      ctx.fillStyle = '#fffaf1'
      ctx.fillRect(left - unit, 75 - unit, 23 * unit, 23 * unit)
      ctx.fillStyle = '#202822'
      for (let row = 0; row < 21; row++) {
        for (let col = 0; col < 21; col++) {
          const anchor = [[0, 0], [0, 14], [14, 0]].find(([y, x]) => row >= y && row < y + 7 && col >= x && col < x + 7)
          const ring = anchor && Math.max(Math.abs(row - anchor[0] - 3), Math.abs(col - anchor[1] - 3))
          if (anchor ? ring === 3 || Number(ring) <= 1 : ((row * 47 + col * 71) ^ ((row + qr) * (col + 5))) % 7 < 3) {
            ctx.fillRect(left + col * unit, 75 + row * unit, unit, unit)
          }
        }
      }
    }
    if (subtitle) {
      ctx.fillStyle = '#253c33'
      ctx.font = 'bold 20px monospace'
      ctx.fillText(subtitle, 256, canvas.height - 21, 465)
    }
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    return map
  }, [title, subtitle, color, width, height, qr])
  useEffect(() => () => texture.dispose(), [texture])
  return <mesh><planeGeometry args={[width, height]} /><meshBasicMaterial map={texture} /></mesh>
}

function Sign({ x, z, title, subtitle, color, qr }: { x: number; z: number; title: string; subtitle?: string; color: string; qr?: number }) {
  const height = qr ? 1.56 : 0.72
  return <group position={[x, 0, z]}>
    <Box at={[0, 0.13, 0]} size={[1.2, 0.26, 0.64]} color="#af8f73" />
    <Box at={[0, 0.87, 0]} size={[0.13, 1.55, 0.13]} color="#967356" />
    <Box at={[0, 1.59, 0]} size={[2.45, height, 0.13]} color="#b69776" />
    <group position={[0, 1.59, 0.07]}><PrintedLabel title={title} subtitle={subtitle} color={color} width={2.45} height={height} qr={qr} /></group>
  </group>
}

function Railway() {
  const train = useRef<Group>(null!)
  const barrier = useRef<Group>(null!)
  const signal = useRef<MeshStandardMaterial>(null!)
  useFrame(() => {
    const time = game.getState().clock
    const closed = crossingClosed(time)
    const phase = crossingPhase(time)
    train.current.visible = closed
    train.current.position.x = crossing.left - 4 + Math.min(1, Math.max(0, (phase - 0.75) / 5.05)) * (crossing.right - crossing.left + 9)
    barrier.current.rotation.z = closed ? 0 : Math.PI / 2
    signal.current.color.set(closed ? '#de3931' : '#51cf70')
    signal.current.emissive.copy(signal.current.color)
  })
  return <group position={[0, 0, crossing.z]}>
    {[-0.55, 0.55].map((z) => <Box key={z} at={[(crossing.left + crossing.right) / 2, 0.06, z]} size={[crossing.right - crossing.left, 0.11, 0.1]} color="#68726c" />)}
    {Array.from({ length: 26 }, (_, index) => <Box key={index} at={[8 + index * 0.8, 0.025, 0]} size={[0.24, 0.06, 1.6]} color="#957a65" />)}
    <Box at={[crossing.x - 2.45, 0.73, -1.97]} size={[0.22, 1.46, 0.22]} color="#795e48" />
    <group ref={barrier} position={[crossing.x - 2.45, 1.27, -1.97]}>
      {Array.from({ length: 10 }, (_, i) => <Box key={i} at={[0.23 + i * 0.47, 0, 0]} size={[0.47, 0.13, 0.16]} color={i % 2 ? '#f4e8cb' : '#b75449'} />)}
    </group>
    <mesh position={[crossing.x - 2.45, 1.7, -1.97]}>
      <sphereGeometry args={[0.21, 16, 12]} /><meshStandardMaterial ref={signal} emissiveIntensity={0.65} />
    </mesh>
    <group ref={train}>
      {[0, -2.15, -4.3].map((x, i) => <group key={x} position={[x, 0, 0]}>
        <Box at={[0, 0.41, 0]} size={[1.91, 0.48, 1.15]} color="#434c47" />
        <Box at={[0, 0.82, 0]} size={[1.76, 0.66, 1.04]} color={i ? '#d7a050' : '#a95546'} />
        <Box at={[i ? 0 : -0.34, 1.16, 0]} size={[i ? 1.55 : 0.74, 0.29, 0.86]} color={i ? '#ecbc69' : '#6c867b'} />
        {[-0.59, 0.59].flatMap((z) => [-0.58, 0.58].map((wheel) => <mesh key={z + '/' + wheel} position={[wheel, 0.26, z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.11, 14]} /><meshStandardMaterial color="#323a34" />
        </mesh>))}
      </group>)}
    </group>
  </group>
}

function Bridge() {
  const center = (bridge.start + bridge.end) / 2
  const length = bridge.end - bridge.start
  return <>
    {[bridge.start, bridge.end].flatMap((x) => [-1, 1].map((side) => {
      const edge = bridge.z + side * bridge.width / 2
      const end = side * 32.5
      return <Box key={x + '/' + side} at={[x, 0.27, (edge + end) / 2]} size={[0.3, 0.54, Math.abs(edge - end)]} color="#b49b7e" />
    }))}
    {Array.from({ length: 16 }, (_, i) => <Box key={i} at={[bridge.start + 0.25 + i * 0.5, 0.025, bridge.z]}
      size={[0.48, 0.05, bridge.width]} color={i % 2 ? '#bd9870' : '#cfa77d'} />)}
    {[-1, 1].map((side) => {
      const z = bridge.z + side * (bridge.width / 2 - 0.13)
      return <group key={side}>
        <Box at={[center, 0.77, z]} size={[length, 0.16, 0.2]} color="#496960" />
        {[bridge.start, center, bridge.end].map((x) => <Box key={x} at={[x, 0.48, z]} size={[0.23, 0.96, 0.24]} color="#496960" />)}
      </group>
    })}
    <Sign x={26} z={9.2} title="FINISH ISLAND" color="#e0c088" />
  </>
}

function BallTossStation() {
  const launcher = useRef<Group>(null!)
  const payload = useRef<Group>(null!)
  const targets = useRef<(Group | null)[]>([])
  useFrame(() => {
    const state = game.getState()
    launcher.current.rotation.set(state.aim.pitch * Math.PI / 180, -state.aim.yaw * Math.PI / 180, 0, 'YXZ')
    payload.current.visible = Boolean(state.ball)
    const ball = state.ball
    if (ball) {
      payload.current.position.set(ball.x, ball.y, ball.z)
      payload.current.children.forEach((child, i) => {
        const elapsed = i * 0.046
        child.position.set(-ball.vx * elapsed, -ball.vy * elapsed - 5 * elapsed * elapsed, -ball.vz * elapsed)
        child.visible = ball.z + child.position.z <= ballOrigin.z && ball.y + child.position.y > 0.08
      })
    }
    targets.current.forEach((target, id) => {
      if (!target) return
      const time = state.hitTimes[id]
      const phase = time === undefined ? 0 : Math.min(1, (state.clock - time) / 0.54)
      target.rotation.x = -Math.PI / 2 * Math.sin(phase * Math.PI / 2)
    })
  })
  return <>
    <Box at={[ballOrigin.x, 0.42, ballOrigin.z]} size={[1.12, 0.84, 0.89]} color="#667b77" />
    <group ref={launcher} position={[ballOrigin.x, ballOrigin.y, ballOrigin.z]}>
      <Box at={[0, -0.18, -0.24]} size={[0.6, 0.19, 0.92]} color="#d39662" />
      {[-1, 1].map((side) => <Box key={side} at={[side * 0.28, 0.01, -0.24]} size={[0.09, 0.24, 0.88]} color="#735f77" />)}
      <mesh><sphereGeometry args={[0.23, 16, 12]} /><meshStandardMaterial color="#f1c263" /></mesh>
    </group>
    <group ref={payload} visible={false}>
      {Array.from({ length: 7 }, (_, i) => <mesh key={i}>
        <sphereGeometry args={[i === 0 ? 0.23 : 0.11 - i * 0.009, 12, 8]} />
        <meshBasicMaterial color={i === 0 ? '#f1ba4b' : '#ffe298'} />
      </mesh>)}
    </group>
    {ballTargets.map((target, i) => {
      const y = target.y - 0.53
      return <group key={i} position={[target.x, y, target.z]}>
        <Box at={[0, -y / 2, 0]} size={[1.5, y, 1.15]} color="#b9a98c" />
        <group ref={(node) => { targets.current[i] = node }}>
          <mesh position={[0, 0.54, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.55, 0.55, 0.16, 32]} /><meshStandardMaterial color={['#b65953', '#6879af', '#648d70'][i]} />
          </mesh>
          <group position={[0, 0.54, 0.085]}><PrintedLabel title={String(i + 1)} color="#f0dcac" width={0.53} height={0.42} /></group>
        </group>
      </group>
    })}
    <Box at={[ballOrigin.x, 0.72, ballOrigin.z - 11.5]} size={[8, 1.44, 0.20]} color="#c7b293" />
  </>
}

export function CompetitionProps({ spectator }: { spectator: boolean }) {
  const marker = useRef<Group>(null!)
  const cargo = useRef<Group>(null!)
  const delivered = useRef<Group>(null!)
  const beacon = useRef<Mesh>(null!)
  useFrame(() => {
    const state = game.getState()
    const destination = routePoint(state)
    marker.current.visible = !spectator && !state.progress.finished
    marker.current.position.set(destination.x, 0.04, destination.z)
    beacon.current.position.y = 2.65 + Math.sin(state.clock * 3) * 0.22
    cargo.current.visible = state.progress.cargo === 'empty'
    delivered.current.visible = state.progress.cargo === 'delivered'
  })
  return <>
    {puzzles.map((puzzle, i) => <Sign key={puzzle.id} {...checkpointSign(puzzle)} title={'QR 0' + (i + 1)} color={puzzle.color} qr={i + 1} />)}
    <Sign {...checkpointSign(stations.target)} title="BALL TOSS QR" color={stations.target.color} qr={7} />
    {Object.values(stations).filter((station) => station !== stations.target).map((station) => <Sign key={station.number} x={station.x + station.width / 2 - 0.4} z={station.z - station.depth / 2 + 0.5}
      title={station.label.toUpperCase()} color={station.color} />)}
    <Sign x={12.15} z={-5.35} title="RAIL CROSSING" color="#ddba72" />
    <Sign x={-17.3} z={-5.8} title="LEFT TURN" color="#c4b6d3" />
    <group ref={cargo}><Box at={[cargoBlocks[1].x, 0.38, cargoBlocks[1].z]} size={[0.78, 0.76, 0.78]} color={cargoBlocks[1].color} /></group>
    {[cargoBlocks[0], cargoBlocks[2]].map((block) => <Box key={block.name} at={[block.x, 0.38, block.z]} size={[0.78, 0.76, 0.78]} color={block.color} />)}
    <group ref={delivered}><Box at={[stations.delivery.x, 0.38, stations.delivery.z]} size={[0.78, 0.76, 0.78]} color={cargoBlocks[1].color} /></group>
    <Railway />
    <Bridge />
    <BallTossStation />
    <Sign x={18.2} z={8.9} title="AUTO EXIT" color="#c4b6d3" />
    <Sign x={7.5} z={-24.5} title="AUTO BRANCH" color="#c4b6d3" />
    <Box at={[stations.finish.x, 0.045, stations.finish.z]} size={[7.4, 0.09, 4.8]} color="#dbb573" />
    <Sign x={stations.finish.x} z={stations.finish.z - 3.1} title="ROVER X FINISH" subtitle="INTERSCHOOL CHAMPIONSHIP" color="#e9c689" />
    <group ref={marker}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[1.42, 1.55, 40]} /><meshBasicMaterial color="#ffe396" transparent opacity={0.85} depthWrite={false} /></mesh>
      <mesh ref={beacon} rotation={[0, 0, Math.PI]}><coneGeometry args={[0.23, 0.36, 4]} /><meshBasicMaterial color="#f5b84b" /></mesh>
    </group>
  </>
}
