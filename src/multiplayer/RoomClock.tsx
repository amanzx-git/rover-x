import { useEffect, useState } from 'react'
import type { RoomSnapshot } from '../../shared/lobby'

export type TimedRoom = { room: RoomSnapshot; receivedAt: number }

export function RoomClock({ room, receivedAt }: TimedRoom) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (room.phase !== 'playing' && room.phase !== 'countdown') return
    const timer = window.setInterval(() => setNow(Date.now()), 150)
    return () => window.clearInterval(timer)
  }, [room.phase])
  const serverNow = room.serverTime + Math.max(0, now - receivedAt)
  if (room.phase === 'waiting') return <strong>Waiting for teams</strong>
  if (room.phase === 'finished') return <strong>Round complete</strong>
  if (room.phase === 'countdown') return <strong role="status">Starting in {Math.max(0, Math.ceil((room.startsAt! - serverNow) / 1000))}</strong>
  const seconds = Math.max(0, Math.ceil((room.endsAt! - (room.pausedAt ?? serverNow)) / 1000))
  return <strong aria-label="Mission time remaining">{room.phase === 'paused' && 'Paused · '}{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong>
}

export function roundTime(room: RoomSnapshot) {
  if (room.phase === 'playing') return undefined
  return Math.max(0, ((room.pausedAt ?? room.endsAt ?? 0) - (room.startsAt ?? 0)) / 1000) *
    Number(room.phase === 'paused' || room.phase === 'finished')
}
