import { Canvas, useFrame } from '@react-three/fiber'
import { FollowCamera } from '../camera/FollowCamera'
import { Rover } from '../rover/Rover'
import { game } from '../state/game'
import { neutralInput } from '../gameplay/multiplayerDrive'
import { readDriveInput } from '../controls/input'
import { World } from '../world/World'
import type { Player } from '../../shared/lobby'
import type { DrivingSession } from '../multiplayer/drivingSession'
import type { Competition } from '../multiplayer/Multiplayer'

type Spectator = { driving: DrivingSession; players: Player[]; follow?: string }
type SceneProps = { suspended: boolean; competition?: Competition; spectator?: Spectator }

function Simulation({ suspended, competition, spectator }: SceneProps) {
  useFrame((_, delta) => {
    if (spectator) { game.setState({ clock: spectator.driving.elapsed }); return }
    if (suspended) return
    const input = readDriveInput()
    if (competition) {
      const { driving } = competition
      game.setState({ rover: driving.advance(game.getState().panel || competition.dashboardOpen ? neutralInput : input, delta), clock: driving.elapsed })
    } else game.getState().advance(input, delta)
  }, -1)
  return null
}

export function GameScene({ suspended, competition, spectator }: SceneProps) {
  const network = spectator ?? competition
  return (
    <Canvas
      camera={{ position: [10, 22, 29], near: 0.1, far: 600, fov: 46 }}
      dpr={[1, 1.75]}
      shadows="soft"
      fallback={<p className="scene-fallback">ROVER X requires a browser with WebGL support.</p>}
    >
      <color attach="background" args={['#eadbc7']} />
      <hemisphereLight args={['#fff9ef', '#ad9d89', 2.05]} />
      <directionalLight
        color="#fff3dd"
        intensity={2.45}
        position={[-18, 42, 17]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={50}
        shadow-camera-bottom={-50}
        shadow-camera-far={125}
        shadow-normalBias={0.025}
        shadow-bias={-0.0002}
      />
      <Simulation suspended={suspended} competition={competition} spectator={spectator} />
      <FollowCamera spectator={spectator} />
      <World competition={Boolean(network)} spectator={Boolean(spectator)} />
      {network ? network.players.map((player) => {
        const { driving } = network
        const local = !spectator && player.id === driving.playerId
        return <Rover key={player.id} player={player} driving={driving} local={local} />
      }) : <Rover />}
    </Canvas>
  )
}


