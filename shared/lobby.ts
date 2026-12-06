import type { MissionCommand, MissionUpdate, Standing } from './mission.js'

export type Team = { teamName: string; schoolName: string; region: string; color: string }
export type Player = Team & { id: string; ready: boolean; teamNumber: number; connected: boolean }
export type RoomPhase = 'waiting' | 'countdown' | 'playing' | 'paused' | 'finished'
export type RoomSnapshot = {
  code: string
  name: string
  maxPlayers: number
  durationMinutes: number
  hostId: string
  players: Player[]
  phase: RoomPhase
  round: number
  completedRounds: number[]
  pausedAt: number | null
  startsAt: number | null
  endsAt: number | null
  serverTime: number
}

export type Session = { playerId: string; token: string }
export type Reply<T = undefined> = { ok: true; data: T } | { ok: false; error: string }
export type CreateRoom = Team & { name: string; maxPlayers: number; durationMinutes: number }
export type JoinRoom = Team & { code: string }
export type HostAction = { type: 'pause' | 'resume' | 'end' | 'next' } | { type: 'remove'; playerId: string }
export type Championship = { code: string; standings: Standing[]; achievements: Achievement[] }
export type Achievement = { id: number; teamName: string; text: string }
export type Joined = { session: Session; room: RoomSnapshot }

export type DriveCommand = { token: string; sequence: number; throttle: number; steering: number }
export type RoverMode = 'manual' | 'stopped' | 'autonomous' | 'charging' | 'scan' | 'saved' | 'damaged' | 'disabled' | 'finished'
export type NetworkRover = { playerId: string; x: number; z: number; heading: number; speed: number; mode: RoverMode; ack: number; carrying: boolean; respawns: number }
export type DrivingFrame = { code: string; elapsed: number; rovers: NetworkRover[] }

export interface ClientEvents {
  'mission:action': (input: MissionCommand, reply: (result: Reply<{ correct?: boolean }>) => void) => void
  'rover:input': (input: DriveCommand) => void
  'room:watch': (input: { code: string }, reply: (result: Reply<RoomSnapshot>) => void) => void
  'room:reconnect': (input: Session & { code: string }, reply: (result: Reply<Joined>) => void) => void
  'room:manage': (input: { token: string; action: HostAction }, reply: (result: Reply) => void) => void
  'room:results': (input: { token: string; round: number }, reply: (result: Reply<Standing[]>) => void) => void
  'room:create': (input: CreateRoom, reply: (result: Reply<Joined>) => void) => void
  'room:join': (input: JoinRoom, reply: (result: Reply<Joined>) => void) => void
  'room:ready': (input: { token: string; ready: boolean }, reply: (result: Reply) => void) => void
  'room:start': (input: { token: string }, reply: (result: Reply) => void) => void
  'room:leave': (input: { token: string }, reply: (result: Reply) => void) => void
}

export interface ServerEvents {
  'mission:update': (update: MissionUpdate) => void
  'mission:standings': (data: Championship) => void
  'rover:state': (frame: DrivingFrame) => void
  'room:removed': (data: { code: string }) => void
  'room:update': (room: RoomSnapshot) => void
}
