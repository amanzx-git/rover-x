import { useState } from 'react'
import type { HostAction, RoomSnapshot } from '../../shared/lobby'
import type { Standing } from '../../shared/mission'

export function spectatorLink(code: string) {
  const url = new URL('/spectate', window.location.origin)
  url.searchParams.set('room', code)
  return url.toString()
}

export function downloadResults(room: RoomSnapshot, standings: Standing[]) {
  const cell = (value: string | number) => {
    const text = String(value)
    return '"' + (/^[\s=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"'
  }
  const header = ['Rank', 'Team', 'School', 'Region', 'Final XP', 'Mission status', 'Completion time (s)', 'Respawns']
  const rows = standings.map((row, index) => [index + 1, row.teamName, row.schoolName, row.region, row.score,
    row.completedAt === null ? 'Did not finish' : 'Completed', row.completedAt?.toFixed(2) ?? '', row.respawns])
  const csv = [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'rover-x-' + room.code + '-round-' + room.round + '.csv'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function HostDashboard({ room, standings, manage, start, exportResults }: {
  room: RoomSnapshot; standings: Standing[]; manage: (action: HostAction) => void; start: () => void; exportResults: (round: number) => void
}) {
  const [copied, setCopied] = useState('')
  const [selectedRound, setSelectedRound] = useState<number>()
  const exportRound = selectedRound ?? room.completedRounds.at(-1)
  const copy = async (label: string, value: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(label + ' copied.') }
    catch { setCopied(value) }
  }
  return <div className="host-dashboard">
    <h2>Host dashboard</h2>
    <div className="play-options">
      <button onClick={() => void copy('Room code', room.code)}>Copy room code</button>
      <button onClick={() => void copy('Spectator link', spectatorLink(room.code))}>Copy spectator link</button>
      <a href={spectatorLink(room.code)} target="_blank" rel="noreferrer">Open broadcast</a>
    </div>
    {copied && <p role="status" className="copy-result">{copied}</p>}
    <ul className="lobby-teams">{room.players.map((player) => {
      const standing = standings.find((item) => item.id === player.id)
      return <li key={player.id}>
        <span className="team-swatch" style={{ backgroundColor: player.color }} />
        <div><strong>Team {player.teamNumber} · {player.teamName}</strong>
          <small>{player.connected ? (player.ready ? 'Connected · Ready' : 'Connected · Not ready') : 'Disconnected · Slot reserved'}</small>
          {standing && <small>{standing.score} XP · {standing.health}% health · {standing.energy}% energy · {standing.progress}% mission</small>}
        </div>
        {player.id !== room.hostId && <button onClick={() => {
          if (window.confirm('Remove ' + player.teamName + ' from this room?')) manage({ type: 'remove', playerId: player.id })
        }}>Remove</button>}
      </li>
    })}</ul>
    <div className="play-options">
      {room.phase === 'waiting' && <button className="primary" disabled={!room.players.every((player) => player.connected && player.ready)}
        onClick={start}>Start competition</button>}
      {room.phase === 'playing' && <button onClick={() => manage({ type: 'pause' })}>Pause</button>}
      {room.phase === 'paused' && <button className="primary" onClick={() => manage({ type: 'resume' })}>Resume</button>}
      {['countdown', 'playing', 'paused'].includes(room.phase) && <button onClick={() => {
        if (window.confirm('End this round and publish its final standings?')) manage({ type: 'end' })
      }}>End competition</button>}
      {room.phase === 'finished' && <>
        <button className="primary" onClick={() => manage({ type: 'next' })}>New round</button>

      </>}
    </div>
    {exportRound !== undefined && <div className="play-options">
      <label>Results <select value={exportRound} onChange={(event) => setSelectedRound(Number(event.target.value))}>
        {room.completedRounds.map((item) => <option key={item} value={item}>Round {item}</option>)}
      </select></label>
      <button onClick={() => exportResults(exportRound)}>Download CSV</button>
    </div>}
  </div>
}
