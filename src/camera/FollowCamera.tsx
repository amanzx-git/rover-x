import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { useRef } from 'react'
import { ballOrigin } from '../gameplay/ballToss'
import type { DrivingSession } from '../multiplayer/drivingSession'
import { cameraFocus, game } from '../state/game'

export function FollowCamera({ spectator }: { spectator?: { driving: DrivingSession; follow?: string } }) {
  const vectors = useRef({ eye: new Vector3(), look: new Vector3(), focus: new Vector3() })
  const { camera, size } = useThree()

  useFrame((_, delta) => {
    const state = game.getState()
    const followed = spectator?.follow ? spectator.driving.observe(spectator.follow)?.pose : undefined
    const { x, z, heading } = followed ?? state.rover
    const { eye, look, focus } = vectors.current
    const station = spectator ? undefined : cameraFocus(state)
    const view = spectator ? (followed ? 'follow' : 'overview') : state.interaction?.type === 'showcase' ? 'close' : state.view
    const fit = Math.max(1, 1.35 * size.height / size.width)
    if (!spectator && state.interaction?.type === 'target') {
      look.set(ballOrigin.x, 1.25, ballOrigin.z - 5.3)
      eye.set(ballOrigin.x, 3.4 * fit, ballOrigin.z + 5.2 * fit)
    } else if (station) {
      const inspection = ['scan', 'puzzle', 'reward'].includes(state.interaction!.type)
      look.set(station.x, inspection ? 1.6 : 0.5, station.z)
      eye.copy(look).add(new Vector3(inspection ? 0.5 : 5, inspection ? 1 : 7, inspection ? 4.4 : 9).multiplyScalar(fit))
    } else if (!spectator && state.guided && state.bridgeReady && !state.progress.bridged) {
      look.set(x + 3, 0.5, z)
      eye.set(x - 7 * fit, 10 * fit, z + 13 * fit)
    } else if (view === 'overview') {
      look.set(0, 0, 0)
      eye.set(17 * fit, 112 * fit, 65 * fit)
    } else if (view === 'onboard') {
      eye.set(x + Math.sin(heading) * 0.66, 1.48, z - Math.cos(heading) * 0.66)
      look.set(x + Math.sin(heading) * 9, 0.72, z - Math.cos(heading) * 9)
    } else {
      look.set(x, view === 'close' ? 0.75 : 0, z)
      eye.copy(look).add(new Vector3(...(view === 'close' ? [3, 3, 5] as const : [8, 16, 19] as const)).multiplyScalar(fit))
    }
    const blend = 1 - Math.exp(-7 * delta)
    camera.position.lerp(eye, blend)
    focus.lerp(look, blend)
    camera.lookAt(focus)
  })
  return null
}
