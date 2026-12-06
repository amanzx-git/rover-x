import { useFrame } from '@react-three/fiber'
import { Billboard, RoundedBox } from '@react-three/drei'
import { useRef } from 'react'
import { MeshStandardMaterial, type Group, type PointLight } from 'three'
import { cargoBlocks, driving, teams } from '../config/game'
import { game } from '../state/game'
import type { Player } from '../../shared/lobby'
import type { DrivingSession } from '../multiplayer/drivingSession'
import { startingBay } from '../gameplay/multiplayerDrive'
import { Box, PrintedLabel } from '../world/CompetitionProps'

const wheelPositions = [
  [-0.78, -0.66], [0.78, -0.66], [-0.78, 0.66], [0.78, 0.66],
]

function Wheel({ x }: { x: number }) {
  const side = Math.sign(x)
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[driving.wheelRadius, driving.wheelRadius, 0.32, 28]} />
        <meshStandardMaterial color="#292d2c" roughness={0.96} />
      </mesh>
      <mesh position={[0, -side * 0.167, 0]}>
        <cylinderGeometry args={[0.228, 0.228, 0.025, 24]} />
        <meshStandardMaterial color="#717c79" roughness={0.66} />
      </mesh>
      <mesh position={[0, -side * 0.191, 0]}>
        <cylinderGeometry args={[0.102, 0.102, 0.025, 16]} />
        <meshStandardMaterial color="#bcd8cf" roughness={0.42} />
      </mesh>
      {Array.from({ length: 16 }, (_, index) => {
        const angle = index * Math.PI / 8
        return (
          <mesh key={index} position={[Math.sin(angle) * 0.36, 0, Math.cos(angle) * 0.36]} rotation={[0, angle, 0]}>
            <boxGeometry args={[0.07, 0.24, 0.035]} />
            <meshStandardMaterial color="#373b38" roughness={1} />
          </mesh>
        )
      })}
    </group>
  )
}

type RoverProps = { player: Player; driving: DrivingSession; local: boolean } | { player?: undefined; driving?: undefined; local?: undefined }

export function Rover({ player, driving: session, local }: RoverProps) {
  const body = useRef<Group>(null!)
  const remotePose = useRef(player ? startingBay(player.teamNumber) : null)
  const teamNumber = player ? String(player.teamNumber).padStart(2, '0') : '01'
  const wheels = useRef<(Group | null)[]>([])

  const rgb = useRef(new MeshStandardMaterial({ emissiveIntensity: 0.9 }))
  const light = useRef<PointLight>(null!)
  const cargo = useRef<Group>(null!)

  useFrame(() => {
    const state = game.getState()
    let pose = state.rover
    let mode = session?.mode
    let carrying = state.progress.cargo === 'carrying'
    if (player && session && !local && remotePose.current) {
      const remote = session.remote(player.id, remotePose.current)
      pose = remotePose.current = remote.rover
      mode = remote.mode
      carrying = remote.carrying
    }
    const { x, z, heading, wheelAngle } = pose
    const finished = player ? mode === 'finished' : state.interaction?.type === 'victory'
    const disabled = player ? mode === 'disabled' : state.interaction?.type === 'disabled'
    const damaged = player ? mode === 'damaged' : state.clock < state.damageUntil
    const saved = player ? mode === 'saved' : state.clock < state.savedUntil
    const scan = player ? mode === 'scan' : state.interaction?.type === 'scan'
    const charging = player ? mode === 'charging' : state.charging
    const auto = player ? mode === 'autonomous' : state.autoIndex >= 0
    const color = finished ? '#ffce50' : disabled || damaged ? '#ff3638'
      : saved || charging ? '#55f688' : scan ? '#bbfbff' : auto ? '#a874ff' : player?.color ?? state.teamColor
    const pulsing = saved || charging || scan || finished
    const intensity = disabled ? 0.2 + 2 * Math.abs(Math.sin(state.clock * 16))
      : pulsing ? 1.35 + 0.65 * Math.sin(state.clock * 8) : 0.95
    rgb.current.color.set(color)
    rgb.current.emissive.set(color)
    rgb.current.emissiveIntensity = intensity
    if (light.current) {
      light.current.color.set(color)
      light.current.intensity = 5.7 * intensity
    }
    if (cargo.current) cargo.current.visible = carrying
    body.current.position.set(x, 0, z)
    body.current.rotation.y = -heading
    wheels.current.forEach((wheel) => {
      if (wheel) wheel.rotation.x = wheelAngle
    })
  })

  return (
    <group ref={body}>
      {player && <Billboard position={[0, 2.0, 0]}>
        <PrintedLabel title={player.teamName} subtitle={'TEAM ' + teamNumber} color="#d2e0d1" width={3.2} height={0.86} />
      </Billboard>}
      <RoundedBox args={[1.47, 0.19, 2.06]} radius={0.08} smoothness={4} position={[0, 0.48, 0]} castShadow>
        <meshStandardMaterial color="#303d3a" roughness={0.8} />
      </RoundedBox>
      <RoundedBox args={[1.38, 0.14, 1.86]} radius={0.06} smoothness={4} position={[0, 0.82, 0]} castShadow>
        <meshStandardMaterial color="#f1eee2" roughness={0.56} />
      </RoundedBox>
      <group position={[0, 0.897, -0.34]} rotation={[-Math.PI / 2, 0, 0]}>
        <PrintedLabel title={(player?.schoolName ?? teams[0].school).toUpperCase()} subtitle={'TEAM ' + teamNumber} color="#d2e0d1" width={1.27} height={0.45} />
      </group>
      <Box at={[0, 0.31, -1.19]} size={[1.16, 0.12, 0.36]} color="#697b76" />
      <group ref={cargo}><Box at={[0, 0.68, -1.31]} size={[0.72, 0.69, 0.72]} color={cargoBlocks[1].color} /></group>
      {wheelPositions.map(([x, z], index) => (
        <group key={index}>
          <mesh position={[x * 0.72, 0.65, z]} castShadow>
            <cylinderGeometry args={[0.055, 0.055, 0.27, 12]} />
            <meshStandardMaterial color="#8a958e" metalness={0.55} roughness={0.42} />
          </mesh>
          <group position={[x, driving.wheelRadius, z]} ref={(wheel) => { wheels.current[index] = wheel }}>
            <Wheel x={x} />
          </group>
        </group>
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <RoundedBox args={[0.08, 0.28, 0.54]} radius={0.035} position={[side * 0.64, 0.65, 0]} castShadow>
            <meshStandardMaterial color="#86a28f" roughness={0.67} />
          </RoundedBox>
          <RoundedBox args={[0.23, 0.1, 0.08]} radius={0.035} position={[side * 0.48, 0.79, -0.94]}>
            <meshStandardMaterial color="#f8f2d5" emissive="#fff0b8" emissiveIntensity={0.55} />
          </RoundedBox>
          <RoundedBox args={[0.22, 0.1, 0.075]} radius={0.026} position={[side * 0.48, 0.76, 0.95]}>
            <meshStandardMaterial color="#b93e44" emissive="#f33d42" emissiveIntensity={0.8} />
          </RoundedBox>
          <RoundedBox args={[0.065, 0.065, 0.94]} radius={0.025} position={[side * 0.72, 0.54, 0]}>
            <primitive object={rgb.current} attach="material" />
          </RoundedBox>
          <RoundedBox args={[0.055, 0.045, 0.67]} radius={0.02} position={[side * 0.55, 0.378, 0]}>
            <primitive object={rgb.current} attach="material" />
          </RoundedBox>
        </group>
      ))}
      {(!player || local) && <pointLight ref={light} distance={3.2} position={[0, 0.22, 0]} />}
      <RoundedBox args={[0.47, 0.21, 0.075]} radius={0.04} position={[0, 0.675, -1.005]} castShadow>
        <meshStandardMaterial color="#617d74" roughness={0.65} />
      </RoundedBox>
      {[-0.115, 0.115].map((x) => (
        <group key={x} position={[x, 0.675, -1.067]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh>
            <cylinderGeometry args={[0.081, 0.081, 0.066, 20]} />
            <meshStandardMaterial color="#bac4bf" metalness={0.62} roughness={0.37} />
          </mesh>
          <mesh position={[0, -0.034, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.056, 20]} />
            <meshStandardMaterial color="#42514e" roughness={0.76} />
          </mesh>
        </group>
      ))}
      <RoundedBox args={[0.82, 0.14, 0.48]} radius={0.065} position={[0, 0.93, 0.34]} castShadow>
        <meshStandardMaterial color="#43534e" roughness={0.65} />
      </RoundedBox>
      <group position={[0, 1.13, 0.28]} rotation={[-0.16, 0, 0]}>
        <RoundedBox args={[0.59, 0.4, 0.09]} radius={0.025} position={[0, -0.03, 0.04]} castShadow>
          <meshStandardMaterial color="#809d8a" roughness={0.72} />
        </RoundedBox>
        <RoundedBox args={[0.91, 0.45, 0.105]} radius={0.055} position={[0, 0.12, -0.03]} castShadow>
          <meshStandardMaterial color="#323e3c" roughness={0.54} />
        </RoundedBox>
        <RoundedBox args={[0.81, 0.34, 0.022]} radius={0.01} position={[0, 0.12, 0.023]}>
          <meshStandardMaterial color="#516967" roughness={0.39} />
        </RoundedBox>
        <mesh position={[-0.31, 0.19, -0.088]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.074, 0.074, 0.03, 20]} />
          <meshStandardMaterial color="#142b29" metalness={0.4} roughness={0.34} />
        </mesh>
      </group>
    </group>
  )
}

