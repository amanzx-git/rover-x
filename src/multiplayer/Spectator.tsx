import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Championship, RoomSnapshot } from '../../shared/lobby'
import type { Standing } from '../../shared/mission'
import { GameScene } from '../scene/GameScene'
import { coldStartMessage, connectionUnconfigured, connectionWindow, openCompetitionSocket } from './connection'
import { DrivingSession } from './drivingSession'
import { RoomClock, roundTime, type TimedRoom } from './RoomClock'
import './broadcast.css'

const medals = ['gold', 'silver', 'bronze'] as const

function Podium({ standings, final }: { standings: Standing[]; final: boolean }) {
  return <div className={'tv-podium' + (final ? ' final-podium' : '')}>
    {standings.slice(0, 3).map((team, index) => <article key={team.id}
      className={'podium-team ' + medals[index]} style={{ '--team': team.color } as CSSProperties}>
      <div className="podium-medal" aria-label={'Rank ' + (index + 1)}>{index + 1}</div>
      <h2>{team.schoolName}</h2>
      <p>{team.teamName} · {team.region}</p>
      <strong>{team.score.toLocaleString()} XP</strong>
    </article>)}
  </div>
}

function LiveScore({ score }: { score: number }) {
  const [last, setLast] = useState({ score, increase: 0 })
  if (score !== last.score) setLast({ score, increase: Math.max(0, score - last.score) })
  const { increase } = last
  return <strong className="tv-score" key={score}>{score.toLocaleString()} <small>XP</small>
    {increase > 0 && <span aria-hidden="true">+{increase}</span>}
  </strong>
}

function LiveRankings({ standings, final }: { standings: Standing[]; final: boolean }) {
  return <ol className="tv-rankings" aria-label="Live rankings" style={{ '--teams': Math.max(1, standings.length) } as CSSProperties}>
    {standings.map((team, index) => <li key={team.id}
      style={{ '--rank': index, '--team': team.color } as CSSProperties}>
      <span className="tv-rank">{index + 1}</span>
      <div className="tv-team"><strong>{team.schoolName}</strong><span>{team.teamName} · {team.region}</span></div>
      <div className="tv-progress">
        <progress value={team.progress} max={100} aria-label={team.teamName + ' mission progress'} />
        <span>{team.progress}% · {team.completedAt !== null ? 'Finished' : final ? 'Did not finish' : team.connected ? 'Connected' : 'Disconnected'}</span>
      </div>
      <LiveScore score={team.score} />
    </li>)}
  </ol>
}

function Confetti() {
  return <div className="tv-confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <i key={index}
    style={{
      left: ((index * 37) % 100) + '%', background: ['#f2cb75', '#b8d5ca', '#d99366'][index % 3],
      animationDelay: (index % 7) * 90 + 'ms', animationDuration: 1800 + (index % 5) * 240 + 'ms',
    }} />)}</div>
}

export function Spectator({ code }: { code: string }) {
  const [timed, setTimed] = useState<TimedRoom>()
  const [board, setBoard] = useState<Championship>({ code, standings: [], achievements: [] })
  const [connection, setConnection] = useState('Connecting…')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [arena, setArena] = useState(false)
  const [target, setTarget] = useState('overview')
  const [fullscreen, setFullscreen] = useState(false)
  const [sound, setSound] = useState(false)
  const [driving, setDriving] = useState(() => new DrivingSession('', 1, '', () => {}))
  const audio = useRef<AudioContext | null>(null)
  const round = useRef(0)
  const played = useRef(0)
  const view = useRef(driving)
  const room = timed?.room
  const final = room?.phase === 'finished'

  useEffect(() => {
    const socket = openCompetitionSocket()
    if (!socket || !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      setConnection(socket ? 'This spectator link has an invalid room code.' : connectionUnconfigured)
      setFailed(true)
      return
    }
    setFailed(false)
    setConnection('Connecting')
    let deadline: number | undefined
    let disposed = false
    const fail = (message: string) => {
      if (disposed) return
      window.clearTimeout(deadline)
      socket.disconnect()
      setConnection(message)
      setFailed(true)
    }
    const waitForConnection = () => {
      window.clearTimeout(deadline)
      deadline = window.setTimeout(() => fail('Could not reach the broadcast server.'), connectionWindow)
    }
    waitForConnection()
    const receive = (next: RoomSnapshot) => {
      if (next.code !== code) return
      if (next.round !== round.current) {
        round.current = next.round
        view.current = new DrivingSession('', 1, '', () => {})
        setDriving(view.current)
      }
      view.current.setClock(roundTime(next))
      setTimed({ room: next, receivedAt: Date.now() })
    }
    socket.on('connect', () => {
      window.clearTimeout(deadline)
      socket.timeout(8000).emit('room:watch', { code }, (failure, reply) => {
        if (disposed) return
        if (!failure && reply?.ok) {
          receive(reply.data)
          setConnection('Live')
        } else {
          fail(reply && !reply.ok ? reply.error : 'Broadcast unavailable')
        }
      })
    })
    socket.on('room:update', receive)
    socket.on('mission:standings', (data) => { if (data.code === code) setBoard(data) })
    socket.on('rover:state', (frame) => { if (frame.code === code) view.current.receive(frame) })
    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') return
      view.current.setClock(view.current.elapsed)
      setConnection('Reconnecting to broadcast')
      waitForConnection()
    })
    socket.connect()
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => {
      disposed = true
      window.clearTimeout(deadline)
      socket.removeAllListeners()
      socket.disconnect()
      document.removeEventListener('fullscreenchange', onFullscreen)
    }
  }, [code, attempt])

  useEffect(() => { if (final) setArena(false) }, [final])

  useEffect(() => {
    if (!final || !sound || !audio.current || played.current === room?.round) return
    const context = audio.current
    played.current = room!.round
    const start = context.currentTime
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((frequency, i) => {
      const tone = context.createOscillator()
      const gain = context.createGain()
      const at = start + i * 0.13
      tone.frequency.value = frequency
      gain.gain.setValueAtTime(0.08, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.27)
      tone.connect(gain).connect(context.destination)
      tone.start(at)
      tone.stop(at + 0.28)
    })
  }, [final, room?.round, sound])

  useEffect(() => () => { void audio.current?.close() }, [])

  async function toggleSound() {
    if (sound) { setSound(false); return }
    try {
      audio.current ??= new AudioContext()
      await audio.current.resume()
      setSound(true)
    } catch { setSound(false) }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { setFullscreen(false) }
  }

  const follow = target === 'leader' ? board.standings[0]?.id : target === 'overview' ? undefined : target
  const recent = board.achievements.slice(-3).reverse()

  return <main className="tv-shell">
    <header className="tv-header">
      <div><strong className="tv-brand">ROVER X</strong><span>Interschool Championship</span></div>
      <div className="tv-title"><h1>{room?.name ?? 'Live broadcast'}</h1>
        {timed && <p>Round {room?.round} <span>·</span> <RoomClock {...timed} /></p>}</div>
      <div className="tv-toolbar">
        <span role="status" className="tv-status">{connection}</span>
        <button onClick={() => setArena(!arena)} disabled={!room}>{arena ? 'Rankings' : 'Live arena'}</button>
        <button onClick={() => void toggleSound()} aria-pressed={sound}>Sound {sound ? 'on' : 'off'}</button>
        <button onClick={() => void toggleFullscreen()}>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
      </div>
    </header>
    {failed ? <div className="tv-connection">
      <p>{connection}</p>
      <div className="tv-toolbar">
        <button onClick={() => setAttempt((value) => value + 1)}>Retry connection</button>
        <a href="/">Play options</a>
      </div>
    </div> : !room && <div className="tv-connection" role="status"><p>{coldStartMessage}</p><a href="/">Play options</a></div>}
    {arena && room ? <section className="tv-arena" aria-label="Live competition arena">
      <GameScene suspended spectator={{ driving, players: room.players, follow }} />
      <label className="tv-camera">Camera<select value={target} onChange={(event) => setTarget(event.target.value)}>
        <option value="overview">Complete arena</option><option value="leader">Follow leader</option>
        {room.players.map((player) => <option key={player.id} value={player.id}>{player.teamName}</option>)}
      </select></label>
    </section> : room && <section className="tv-board" aria-label={final ? 'Final results' : 'Championship leaderboard'}>
      {final && <Confetti key={room.round} />}
      <div className="tv-headline"><h2>{final ? 'Final podium' : 'Championship standings'}</h2></div>
      <Podium standings={board.standings} final={Boolean(final)} />
      <div className="tv-details">
        <LiveRankings key={room.round} standings={board.standings} final={Boolean(final)} />
        <aside className="tv-achievements">
          <h2>Recent achievements</h2>
          {recent.length ? <ul>{recent.map((item) => <li key={item.id}><strong>{item.text}</strong><span>{item.teamName}</span></li>)}</ul>
            : <p>Achievements appear as teams complete objectives.</p>}
        </aside>
      </div>
    </section>}
  </main>
}
