import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { ExtrudeGeometry, Shape } from 'three'
import { field } from '../config/game'
import { makeFieldTexture } from './fieldTexture'
import { CompetitionProps } from './CompetitionProps'

function roundedTop() {
  const { radius: r, width, depth } = field
  const w = width / 2
  const d = depth / 2
  const shape = new Shape()
  shape.moveTo(-w + r, -d)
  shape.lineTo(w - r, -d)
  shape.absarc(w - r, -d + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(w, d - r)
  shape.absarc(w - r, d - r, r, 0, Math.PI / 2, false)
  shape.lineTo(-w + r, d)
  shape.absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(-w, -d + r)
  shape.absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5, false)
  shape.closePath()
  return shape
}

function Platform({ competition }: { competition: boolean }) {
  const texture = useMemo(() => makeFieldTexture(competition), [competition])
  const geometry = useMemo(() => {
    const geometry = new ExtrudeGeometry(roundedTop(), {
      depth: 0.76, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.13,
      bevelSegments: 4, curveSegments: 16,
    })
    const positions = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < geometry.groups[0].count; i++) {
      uv.setXY(i, positions.getX(i) / field.width + 0.5, positions.getY(i) / field.depth + 0.5)
    }
    return geometry
  }, [])

  useEffect(() => () => texture.dispose(), [texture])
  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.89, 0]} castShadow receiveShadow>
      <meshStandardMaterial attach="material-0" map={texture} roughness={0.97} />
      <meshStandardMaterial attach="material-1" color="#c0a789" roughness={0.86} />
    </mesh>
  )
}

const barrierX = field.width / 2 - field.barrierInset
const barrierZ = field.depth / 2 - field.barrierInset

function Barrier({ x, z, length, turn = false }: { x: number; z: number; length: number; turn?: boolean }) {
  return (
    <group position={[x, 0, z]} rotation={[0, turn ? Math.PI / 2 : 0, 0]}>
      <RoundedBox args={[length, 0.33, 0.34]} radius={0.07} smoothness={3} position={[0, 0.165, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#ac806b" roughness={0.87} />
      </RoundedBox>
      <RoundedBox args={[length - 0.08, 0.075, 0.31]} radius={0.03} smoothness={3} position={[0, 0.333, 0]} castShadow>
        <meshStandardMaterial color="#f0d5af" roughness={0.88} />
      </RoundedBox>
    </group>
  )
}

export function World({ competition, spectator }: { competition: boolean; spectator: boolean }) {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.04, 0]} receiveShadow>
        <planeGeometry args={[300, 300]} />
        <meshStandardMaterial color="#e5d1b9" roughness={1} />
      </mesh>
      <Platform competition={competition} />
      <CompetitionProps spectator={spectator} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Barrier x={0} z={side * barrierZ} length={barrierX * 2 - 0.55} />
          <Barrier x={side * barrierX} z={0} length={barrierZ * 2 - 0.55} turn />
        </group>
      ))}
    </>
  )
}

