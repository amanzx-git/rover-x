import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import express from 'express'
import { Server, type Socket } from 'socket.io'
import { drivingStep, neutralInput, startingBay } from '../src/gameplay/multiplayerDrive.js'
import type { DriveInput } from '../src/gameplay/drive.js'
import type { Achievement, ClientEvents, NetworkRover, Joined, Player, Reply, RoomSnapshot, ServerEvents, Team } from '../shared/lobby.js'

import { createMission } from '../src/state/missionState.js'
import { missionPercent } from '../src/gameplay/mission.js'
import { missionFields, type MissionView, type Standing } from '../shared/mission.js'
import { applyMissionAction, canDrive, object, roverMode } from './mission.js'

type Membership = { code: string; playerId: string; token: string }
type SocketData = { membership?: Membership; watching?: string }
type Client = Socket<ClientEvents, ServerEvents, never, SocketData>
type Driver = {
  mission: ReturnType<typeof createMission>
  socketId: string | null
  token: string
  expiresAt: number
  sent: Partial<MissionView>
  actionSequence: number
  input: DriveInput
  receivedAt: number
  sequence: number
}
type Room = Omit<RoomSnapshot, 'serverTime' | 'players' | 'completedRounds'> & {
  players: Map<string, Player>
  drivers: Map<string, Driver>
  standings: Map<string, Standing>
  standingsDirty: boolean
  achievements: Achievement[]
  leaderId: string | null
  results: Map<number, Standing[]>
  timer?: ReturnType<typeof setTimeout>
}

const app = express()
app.disable('x-powered-by')
app.get('/health', (_req, res) => res.set('Cache-Control', 'no-store').json({ ok: true }))
const http = createServer(app)

const localOrigins = ['localhost', '127.0.0.1'].flatMap((host) => [5173, 4173].map((port) => 'http://' + host + ':' + port))
const origins = new Set((process.env.CORS_ORIGINS ?? (process.env.NODE_ENV === 'production' ? '' : localOrigins.join(',')))
  .split(',').map((origin) => origin.trim()).filter(Boolean).map((origin) => {
    const url = URL.parse(origin)
    if (!url || !['http:', 'https:'].includes(url.protocol) || origin.replace(/\/$/, '') !== url.origin) {
      throw new Error('CORS_ORIGINS must contain exact HTTP(S) origins, without paths or wildcards.')
    }
    return url.origin
  }))
if (process.env.NODE_ENV === 'production' && origins.size === 0) {
  throw new Error('Set CORS_ORIGINS to the deployed frontend origin before starting the production server.')
}
const acceptsOrigin = (origin?: string) => origin === undefined || origins.has(origin)
const io = new Server<ClientEvents, ServerEvents, never, SocketData>(http, {
  cors: { origin: (origin, done) => done(null, acceptsOrigin(origin)) },
  allowRequest: (request, done) => done(null, acceptsOrigin(request.headers.origin)),
  maxHttpBufferSize: 4096,
})
const rooms = new Map<string, Room>()
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const countdownMs = 5000
const reservationMs = 5 * 60_000

function newCode() {
  let code: string
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (rooms.has(code))
  return code
}

function snapshot({ timer: _timer, drivers: _drivers, standings: _standings, standingsDirty: _dirty, achievements: _achievements, leaderId: _leader, results, players, ...room }: Room): RoomSnapshot {
  return { ...room, players: [...players.values()], completedRounds: [...results.keys()], serverTime: Date.now() }
}

function publish(room: Room) {
  io.to(room.code).emit('room:update', snapshot(room))
}

function field(input: unknown, max: number) {
  if (typeof input !== 'string') return undefined
  const value = input.trim()
  if (value && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value)) return value
}

function roomCode(input: unknown) {
  const code = field(input, 6)?.toUpperCase()
  return code && /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? code : undefined
}

function team(input: Record<string, unknown>): Team | undefined {
  const teamName = field(input.teamName, 40)
  const schoolName = field(input.schoolName, 60)
  const region = field(input.region, 40)
  const color = field(input.color, 7)
  if (teamName && schoolName && region && color && /^#[0-9a-f]{6}$/i.test(color)) {
    return { teamName, schoolName, region, color }
  }
}

function join(client: Client, room: Room, profile: Team): Joined {
  const playerId = randomUUID()
  const token = randomBytes(32).toString('base64url')
  client.data.membership = { code: room.code, playerId, token }
  client.join(room.code)
  const occupied = new Set(Array.from(room.players.values(), (player) => player.teamNumber))
  let teamNumber = 1
  while (occupied.has(teamNumber)) teamNumber++
  room.players.set(playerId, { ...profile, id: playerId, ready: false, teamNumber, connected: true })
  const mission = createMission({ start: startingBay(teamNumber), authoritative: true })
  room.drivers.set(playerId, {
    mission, socketId: client.id, token, expiresAt: 0, sent: {}, actionSequence: 0, input: neutralInput, receivedAt: 0, sequence: 0,
  })
  room.standings.set(playerId, { ...profile, id: playerId, teamNumber, score: 0, health: 100, energy: 76, connected: true, progress: 0, completedAt: null, respawns: 0 })
  room.standingsDirty = true
  if (!room.hostId) room.hostId = playerId
  return { session: { playerId, token }, room: snapshot(room) }
}

function clearMovement(driver: Driver) {
  driver.input = neutralInput
  driver.receivedAt = 0
  const rover = driver.mission.getState().rover
  if (rover.speed) driver.mission.setState({ rover: { ...rover, speed: 0 } })
}

function remove(room: Room, playerId: string, kicked = false) {
  const driver = room.drivers.get(playerId)
  const client = driver?.socketId ? io.sockets.sockets.get(driver.socketId) : undefined
  if (client) {
    delete client.data.membership
    client.leave(room.code)
    if (kicked) client.emit('room:removed', { code: room.code })
  }
  room.players.delete(playerId)
  room.drivers.delete(playerId)
  if (room.phase === 'waiting' || room.phase === 'countdown') room.standings.delete(playerId)
  else {
    const standing = room.standings.get(playerId)
    if (standing) room.standings.set(playerId, { ...standing, connected: false })
  }
  if (!room.players.size) {
    finish(room)
    io.in(room.code).socketsLeave(room.code)
    rooms.delete(room.code)
    return
  }
  if (room.hostId === playerId) {
    room.hostId = ([...room.players.values()].find((player) => player.connected) ?? room.players.values().next().value!).id
  }
  if (room.phase === 'countdown') {
    clearTimeout(room.timer)
    room.phase = 'waiting'
    room.startsAt = room.endsAt = null
  }
  publish(room)
  publishStandings(room)
  publishRovers(room, elapsed(room))
}

function authorize(client: Client, input: unknown) {
  const membership = client.data.membership
  if (!membership || membership.token !== object(input).token) return
  const room = rooms.get(membership.code)
  const player = room?.players.get(membership.playerId)
  const driver = room?.drivers.get(membership.playerId)
  if (room && player && driver?.socketId === client.id) return { room, player, driver }
}

function elapsed(room: Room, now = Date.now()) {
  return room.startsAt === null ? 0 : Math.max(0, (Math.min(room.pausedAt ?? now, room.endsAt!) - room.startsAt) / 1000)
}

function announce(room: Room, teamName: string, text: string) {
  const id = (room.achievements.at(-1)?.id ?? 0) + 1
  room.achievements = [...room.achievements.slice(-7), { id, teamName, text }]
}

function championship(room: Room) {
  const standings = [...room.standings.values()].sort((a, b) =>
    b.score - a.score || b.progress - a.progress ||
    (a.completedAt ?? Infinity) - (b.completedAt ?? Infinity) || a.teamNumber - b.teamNumber)
  return { code: room.code, standings, achievements: room.achievements }
}

function publishStandings(room: Room) {
  const leader = championship(room).standings[0]
  if (leader?.score && room.leaderId !== leader.id) {
    room.leaderId = leader.id
    announce(room, leader.teamName, 'New championship leader')
  }
  io.to(room.code).emit('mission:standings', championship(room))
  room.standingsDirty = false
}

const achievementLabels: Record<string, string> = {
  'Autonomous route complete': 'Autonomous zone completed',
  'Cargo delivered': 'Cargo delivered',
  'Bridge crossed': 'Final bridge crossed',
  'Precision parking': 'Perfect parking',
  'Mission complete': 'Mission completed',
}

function publishMission(room: Room, driver: Driver, playerId: string, elapsed: number, full = false) {
  const state = driver.mission.getState()
  const changes: Partial<MissionView> = {}
  const previous = driver.sent
  const name = room.players.get(playerId)!.teamName
  if (state.progress.checkpoints > (previous.progress?.checkpoints ?? 0)) announce(room, name, 'Puzzle completed')
  if (state.progress.targetDone && !previous.progress?.targetDone) announce(room, name, 'Target challenge completed')
  const lastNotice = previous.scoreNotices?.at(-1)?.id ?? 0
  for (const notice of state.scoreNotices) {
    const text = achievementLabels[notice.label]
    if (text && notice.id > lastNotice) announce(room, name, text)
  }
  for (const field of missionFields) {
    const value = field === 'energy' || field === 'health' ? Math.ceil(state[field]) : state[field]
    if (full || value !== driver.sent[field]) Object.assign(changes, { [field]: value })
  }
  if (Object.keys(changes).length) {
    driver.sent = { ...driver.sent, ...changes }
    if (driver.socketId) io.to(driver.socketId).emit('mission:update', { code: room.code, elapsed, state: changes })
  }
  const standing = room.standings.get(playerId)!
  const progress = missionPercent(state.progress)
  const health = Math.ceil(state.health)
  const energy = Math.ceil(state.energy)
  if (standing.health !== health || standing.energy !== energy || standing.score !== state.score || standing.progress !== progress || standing.completedAt !== state.completedAt ||
      standing.respawns !== state.respawns) {
    room.standings.set(playerId, { ...standing, score: state.score, health, energy, progress, completedAt: state.completedAt, respawns: state.respawns })
    room.standingsDirty = true
  }
}

function publishRovers(room: Room, time: number, reliable = true, target = room.code) {
  const rovers: NetworkRover[] = [...room.drivers].map(([playerId, driver]) => {
    const state = driver.mission.getState()
    const { x, z, heading, speed } = state.rover
    return {
      playerId, x, z, heading, speed, ack: driver.sequence,
      mode: driver.socketId ? roverMode(state) : 'stopped', carrying: state.progress.cargo === 'carrying',
      respawns: state.respawns,
    }
  })
  const audience = reliable ? io.to(target) : io.to(target).volatile
  audience.emit('rover:state', { code: room.code, elapsed: time, rovers })
}

setInterval(() => {
  const now = Date.now()
  for (const room of rooms.values()) {
    for (const [id, driver] of room.drivers) {
      if (!driver.socketId && now >= driver.expiresAt) remove(room, id)
    }
    if (room.phase !== 'playing' || now >= room.endsAt!) continue
    const time = elapsed(room, now)
    for (const [playerId, driver] of room.drivers) {
      if (!driver.socketId) continue
      const before = driver.mission.getState()
      const driving = canDrive(before)
      const input = driving && now - driver.receivedAt <= 300 ? driver.input : neutralInput
      before.advance(input, drivingStep, time)
      if (driving !== canDrive(driver.mission.getState())) driver.input = neutralInput
      publishMission(room, driver, playerId, time)
    }
    publishRovers(room, time, false)
    if (room.standingsDirty) publishStandings(room)
  }
}, drivingStep * 1000)

function finish(room: Room) {
  if (room.phase !== 'finished') {
    const now = room.pausedAt ?? Date.now()
    room.endsAt = Math.min(room.endsAt ?? now, now)
  }
  clearTimeout(room.timer)
  room.phase = 'finished'
  for (const driver of room.drivers.values()) clearMovement(driver)
  if (!room.results.has(room.round)) {
    room.results.set(room.round, championship(room).standings.map((standing) => ({ ...standing })))
  }
  publishStandings(room)
  publish(room)
  publishRovers(room, elapsed(room))
}

function scheduleEnd(room: Room) {
  room.timer = setTimeout(() => finish(room), Math.max(0, room.endsAt! - Date.now()))
}

function start(room: Room) {
  room.phase = 'countdown'
  room.startsAt = Date.now() + countdownMs
  room.endsAt = room.startsAt + room.durationMinutes * 60_000
  room.timer = setTimeout(() => {
    room.phase = 'playing'
    scheduleEnd(room)
    publish(room)
  }, countdownMs)
  publish(room)
  publishStandings(room)
  publishRovers(room, 0)
}

function nextRound(room: Room) {
  room.round++
  room.phase = 'waiting'
  room.startsAt = room.endsAt = room.pausedAt = null
  room.achievements = []
  room.leaderId = null
  room.standings.clear()
  for (const [id, player] of room.players) {
    const driver = room.drivers.get(id)!
    const { teamNumber, teamName, schoolName, region, color, connected } = player
    player.ready = false
    driver.mission = createMission({ start: startingBay(teamNumber), authoritative: true })
    driver.sent = {}
    driver.sequence = driver.actionSequence = 0
    clearMovement(driver)
    room.standings.set(id, { id, teamNumber, teamName, schoolName, region, color, connected, score: 0, health: 100, energy: 76, progress: 0, completedAt: null, respawns: 0 })
  }
  publish(room)
  publishStandings(room)
  publishRovers(room, 0)
}

const fail = (error: string): Reply<never> => ({ ok: false, error })
const ok: Reply = { ok: true, data: undefined }

io.on('connection', (client) => {
  client.on('room:watch', (input, reply) => {
    if (typeof reply !== 'function') return
    if (client.data.membership) return reply(fail('Leave your current room first.'))
    const code = roomCode(object(input).code)
    const room = code ? rooms.get(code) : undefined
    if (!room) return reply(fail('Room not found.'))
    if (client.data.watching) client.leave(client.data.watching)
    client.data.watching = room.code
    client.join(room.code)
    reply({ ok: true, data: snapshot(room) })
    client.emit('mission:standings', championship(room))
    publishRovers(room, elapsed(room), true, client.id)
  })

  client.on('room:reconnect', (input, reply) => {
    if (typeof reply !== 'function') return
    if (client.data.membership || client.data.watching) return reply(fail('This connection already has a room.'))
    const data = object(input)
    const code = roomCode(data.code)
    const room = code ? rooms.get(code) : undefined
    const player = room && typeof data.playerId === 'string' ? room.players.get(data.playerId) : undefined
    const driver = player ? room?.drivers.get(player.id) : undefined
    if (!room || !player || !driver || driver.token !== data.token || (!driver.socketId && Date.now() >= driver.expiresAt)) {
      return reply(fail('The session has expired.'))
    }
    if (driver.socketId) return reply(fail('The session is still connected.'))
    const session = { playerId: player.id, token: driver.token }
    client.data.membership = { code: room.code, ...session }
    driver.socketId = client.id
    driver.expiresAt = 0
    driver.sequence = driver.actionSequence = 0
    player.connected = true
    room.standings.get(player.id)!.connected = true
    client.join(room.code)
    reply({ ok: true, data: { session, room: snapshot(room) } })
    publish(room)
    publishMission(room, driver, player.id, elapsed(room), true)
    publishStandings(room)
    publishRovers(room, elapsed(room))
  })

  client.on('room:manage', (input, reply) => {
    if (typeof reply !== 'function') return
    const member = authorize(client, input)
    if (!member || member.room.hostId !== member.player.id) return reply(fail('Only the host can manage this room.'))
    const { room } = member
    const action = object(input.action)
    const now = Date.now()
    if (action.type === 'pause' && room.phase === 'playing' && now < room.endsAt!) {
      clearTimeout(room.timer)
      room.pausedAt = now
      room.phase = 'paused'
      for (const driver of room.drivers.values()) clearMovement(driver)
      publish(room)
      publishRovers(room, elapsed(room))
    } else if (action.type === 'resume' && room.phase === 'paused') {
      const delay = now - room.pausedAt!
      room.startsAt! += delay
      room.endsAt! += delay
      room.pausedAt = null
      room.phase = 'playing'
      scheduleEnd(room)
      publish(room)
    } else if (action.type === 'end' && ['countdown', 'playing', 'paused'].includes(room.phase)) {
      finish(room)
    } else if (action.type === 'next' && room.phase === 'finished') {
      nextRound(room)
    } else if (action.type === 'remove' && typeof action.playerId === 'string' &&
      action.playerId !== room.hostId && room.players.has(action.playerId)) {
      remove(room, action.playerId, true)
    } else return reply(fail('This host action is unavailable.'))
    reply(ok)
  })

  client.on('room:results', (input, reply) => {
    if (typeof reply !== 'function') return
    const member = authorize(client, input)
    if (!member || member.room.hostId !== member.player.id) return reply(fail('Only the host can export final results.'))
    if (!Number.isSafeInteger(input.round) || input.round < 1) return reply(fail('Enter a valid round number.'))
    const standings = member.room.results.get(input.round)
    if (!standings) return reply(fail('This round has no final results.'))
    reply({ ok: true, data: standings })
  })

  let lastAction = -Infinity
  client.on('mission:action', (input, reply) => {
    if (typeof reply !== 'function') return
    const now = Date.now()
    const member = authorize(client, input)
    if (!member || member.room.phase !== 'playing' || now >= member.room.endsAt!) {
      return reply(fail('The mission is unavailable.'))
    }
    const driver = member.room.drivers.get(member.player.id)
    if (!driver || !Number.isSafeInteger(input.sequence) || input.sequence <= driver.actionSequence || now - lastAction < 100) {
      return reply(fail('This command is stale or too frequent.'))
    }
    driver.actionSequence = input.sequence
    lastAction = now
    const before = driver.mission.getState()
    const result = applyMissionAction(before, input.action)
    if (!result) return reply(fail('This action is unavailable.'))
    if (!canDrive(driver.mission.getState())) driver.input = neutralInput
    publishMission(member.room, driver, member.player.id, (now - member.room.startsAt!) / 1000)
    if (member.room.standingsDirty) publishStandings(member.room)
    reply({ ok: true, data: result })
  })
  let allowance = 4
  let rateTime = Date.now()
  client.on('rover:input', (input) => {
    const now = Date.now()
    allowance = Math.min(4, allowance + Math.max(0, now - rateTime) * 0.025)
    rateTime = now
    if (allowance < 1) return
    allowance--
    const member = authorize(client, input)
    if (!member || member.room.phase !== 'playing' || now >= member.room.endsAt!) return
    const driver = member.room.drivers.get(member.player.id)
    const { sequence, throttle, steering } = input
    if (!driver || !Number.isSafeInteger(sequence) || sequence <= driver.sequence ||
        typeof throttle !== 'number' || !Number.isFinite(throttle) || Math.abs(throttle) > 1 ||
        typeof steering !== 'number' || !Number.isFinite(steering) || Math.abs(steering) > 1) return
    driver.sequence = sequence
    driver.input = canDrive(driver.mission.getState()) ? { throttle, steering } : neutralInput
    driver.receivedAt = now
  })

  client.on('room:create', (input, reply) => {
    if (typeof reply !== 'function') return
    if (client.data.membership || client.data.watching) return reply(fail('Leave your current room first.'))
    const data = object(input)
    const profile = team(data)
    const name = field(data.name, 60)
    const maxPlayers = data.maxPlayers === undefined ? 8 : data.maxPlayers
    const durationMinutes = data.durationMinutes
    if (!profile || !name || typeof maxPlayers !== 'number' || !Number.isInteger(maxPlayers) ||
        maxPlayers < 2 || maxPlayers > 8 || typeof durationMinutes !== 'number' ||
        !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 120) {
      return reply(fail('Enter valid team details, 2–8 players, and a mission duration of 1–120 minutes.'))
    }
    const room: Room = {
      code: newCode(), name, maxPlayers, durationMinutes, hostId: '', players: new Map(), drivers: new Map(), standings: new Map(), standingsDirty: false, achievements: [], leaderId: null, results: new Map(),
      round: 1, pausedAt: null, phase: 'waiting', startsAt: null, endsAt: null,
    }
    rooms.set(room.code, room)
    reply({ ok: true, data: join(client, room, profile) })
    publish(room)
    publishStandings(room)
  })

  client.on('room:join', (input, reply) => {
    if (typeof reply !== 'function') return
    if (client.data.membership || client.data.watching) return reply(fail('Leave your current room first.'))
    const data = object(input)
    const code = roomCode(data.code)
    const profile = team(data)
    if (!profile || !code) return reply(fail('Enter a valid room code and team details.'))
    const room = rooms.get(code)
    if (!room) return reply(fail('Room not found.'))
    if (room.phase !== 'waiting') return reply(fail('This competition has already started.'))
    if (room.players.size >= room.maxPlayers) return reply(fail('This room is full.'))
    reply({ ok: true, data: join(client, room, profile) })
    publish(room)
    publishStandings(room)
  })

  client.on('room:ready', (input, reply) => {
    if (typeof reply !== 'function') return
    const member = authorize(client, input)
    if (!member) return reply(fail('Your room session is invalid.'))
    if (member.room.phase !== 'waiting' || typeof input.ready !== 'boolean') return reply(fail('Ready status cannot be changed.'))
    member.player.ready = input.ready
    reply(ok)
    publish(member.room)
  })

  client.on('room:start', (input, reply) => {
    if (typeof reply !== 'function') return
    const member = authorize(client, input)
    if (!member || member.room.hostId !== member.player.id) return reply(fail('Only the host can start the competition.'))
    const { room } = member
    if (room.phase !== 'waiting' || ![...room.players.values()].every((player) => player.connected && player.ready)) {
      return reply(fail('All teams must be ready before starting.'))
    }
    start(room)
    reply(ok)
  })

  client.on('room:leave', (input, reply) => {
    if (typeof reply !== 'function') return
    const member = authorize(client, input)
    if (!member) return reply(fail('Your room session is invalid.'))
    remove(member.room, member.player.id)
    reply(ok)
  })

  client.on('disconnecting', () => {
    const member = authorize(client, client.data.membership)
    if (!member) return
    const { room, player, driver } = member
    client.leave(room.code)
    driver.socketId = null
    driver.expiresAt = Date.now() + reservationMs
    clearMovement(driver)
    player.connected = false
    room.standings.get(player.id)!.connected = false
    publish(room)
    publishStandings(room)
    publishRovers(room, elapsed(room))
  })
})

const port = Number(process.env.PORT ?? 3001)
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 to 65535.')
http.listen(port, '0.0.0.0', () => {
  console.log('ROVER X room server listening on', http.address())
})
