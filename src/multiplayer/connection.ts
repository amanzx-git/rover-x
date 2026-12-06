import { io, type Socket } from 'socket.io-client'
import type { ClientEvents, ServerEvents } from '../../shared/lobby'

export type RoomSocket = Socket<ServerEvents, ClientEvents>

export const connectionWindow = 90_000
export const coldStartMessage = 'The free competition server may be waking up. This can take about a minute. We’ll retry automatically.'
export const connectionFailure = 'Could not reach the competition server. Retry or choose Single Player.'
export const connectionUnconfigured = 'Multiplayer is unavailable. The server URL is missing or invalid.'

export function openCompetitionSocket(): RoomSocket | undefined {
  const { hostname, protocol } = window.location
  const loopback = hostname === 'localhost' || hostname === '127.0.0.1'
  const configured = import.meta.env.VITE_SERVER_URL?.trim()
  const address = configured || (import.meta.env.DEV || loopback ? 'http://localhost:3001' : '')
  if (!address) return
  let url: URL
  try { url = new URL(address) } catch { return }
  if (url.protocol !== 'https:' && (url.protocol !== 'http:' || protocol === 'https:')) return
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return

  return io(url.origin, {
    autoConnect: false,
    reconnection: true,
    timeout: 10_000,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 8000,
  })
}
