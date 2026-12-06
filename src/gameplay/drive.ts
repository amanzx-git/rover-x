import { driving, field } from '../config/game.js'

export interface DriveInput {
  throttle: number
  steering: number
}

export interface RoverState {
  x: number
  z: number
  heading: number
  speed: number
  wheelAngle: number
}

export function stepRover(rover: RoverState, input: DriveInput, delta: number): RoverState {
  const dt = Math.min(delta, 0.05)
  const target = input.throttle * (input.throttle < 0 ? driving.reverseSpeed : driving.forwardSpeed)
  const rate = target === 0 || target * rover.speed < 0 ? driving.braking : driving.acceleration
  const change = Math.max(-rate * dt, Math.min(rate * dt, target - rover.speed))
  const speed = rover.speed + change
  const heading = rover.heading +
    input.steering * driving.steering * Math.min(1, Math.abs(speed) / 1.7) * Math.sign(speed) * dt
  const nextX = rover.x + Math.sin(heading) * speed * dt
  const nextZ = rover.z - Math.cos(heading) * speed * dt

  const limitX = field.width / 2 - field.edgeMargin
  const limitZ = field.depth / 2 - field.edgeMargin
  const x = Math.max(-limitX, Math.min(limitX, nextX))
  const z = Math.max(-limitZ, Math.min(limitZ, nextZ))

  return {
    x, z, heading, speed,
    wheelAngle: (rover.wheelAngle - Math.hypot(x - rover.x, z - rover.z) *
      Math.sign(speed) / driving.wheelRadius) % (Math.PI * 2),
  }
}
