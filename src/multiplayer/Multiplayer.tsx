import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { HostAction, Joined, Player, Reply, RoomSnapshot, Session } from '../../shared/lobby'
import type { MissionAction, Standing } from '../../shared/mission'
import { HostDashboard, downloadResults } from './HostDashboard'
import { RoomClock, roundTime, type TimedRoom } from './RoomClock'
import { CompetitionRankings } from './CompetitionRankings'
import { teamColors } from '../config/game'
import { clearDriveInput } from '../controls/input'
import { game } from '../state/game'
import { DrivingSession } from './drivingSession'
import { coldStartMessage, connectionFailure, connectionUnconfigured, connectionWindow, openCompetitionSocket, type RoomSocket } from './connection'

type Screen = 'entry' | 'single' | 'host' | 'join' | 'room'
export type Competition = {
  driving: DrivingSession
  players: Player[]
  standings: Standing[]
  roomCode: string
  paused: boolean
  dashboardOpen: boolean
  reconnecting: boolean
  action: (action: MissionAction) => Promise<{ correct?: boolean } | undefined>
}

function ConnectionStatus({ driving }: { driving: DrivingSession }) {
  const [connected, setConnected] = useState(() => driving.hasSignal)
  useEffect(() => {
    const timer = window.setInterval(() => setConnected(driving.hasSignal), 250)
    return () => window.clearInterval(timer)
  }, [driving])
  return <span role="status">{connected ? 'Connected' : 'Connection interrupted'}</span>
}

export function CompetitionIdentity({ competition }: { competition: Competition }) {
  const me = competition.players.find((player) => player.id === competition.driving.playerId)
  if (!me) return null
  return <div className="multiplayer-hud">
    <div className="hud-top">
      <strong><span className="team-swatch" style={{ backgroundColor: me.color }} /> Team {String(me.teamNumber).padStart(2, '0')}</strong>
      {competition.reconnecting ? <span role="status">Reconnecting?</span> : competition.paused ? <span role="status">Paused</span> : <ConnectionStatus driving={competition.driving} />}
    </div>
    <div className="multiplayer-team">{me.teamName}</div>
    <div className="hud-top"><span>Room {competition.roomCode}</span><span>{competition.players.filter((player) => player.connected).length} connected</span></div>
  </div>
}

function TeamFields() {
  return <>
    <label>Team name<input name="teamName" required maxLength={40} /></label>
    <label>School name<input name="schoolName" required maxLength={60} /></label>
    <label>Region<input name="region" required maxLength={40} /></label>
    <label>Rover RGB colour<select name="color" defaultValue={teamColors[0]}>
      {teamColors.map((color, i) => <option key={color} value={color}>{['Teal', 'Blue', 'Orange', 'Purple', 'Gold'][i]}</option>)}
    </select></label>
  </>
}

export function Multiplayer({ children }: { children: (suspended: boolean, competition?: Competition) => ReactNode }) {
  const [screen, setScreen] = useState<Screen>('entry')
  const [timed, setTimed] = useState<TimedRoom>()
  const [standings, setStandings] = useState<Standing[]>([])
  const [playerId, setPlayerId] = useState<string>()
  const [dashboard, setDashboard] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [canRetry, setCanRetry] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const socket = useRef<RoomSocket | null>(null)
  const membership = useRef<(Session & { code: string }) | null>(null)
  const actionSequence = useRef(0)
  const round = useRef(0)
  const reconnectDeadline = useRef(0)
  const reconnectTimer = useRef<number | undefined>(undefined)
  const connectionTimer = useRef<number | undefined>(undefined)
  const driving = useRef<DrivingSession | null>(null)
  const singlePlayer = useRef<ReturnType<typeof game.getState> | null>(null)
  const room = timed?.room

  useEffect(() => () => {
    window.clearTimeout(reconnectTimer.current)
    window.clearTimeout(connectionTimer.current)
    socket.current?.removeAllListeners()
    socket.current?.disconnect()
  }, [])

  function changeScreen(next: Screen) {
    clearDriveInput()
    setError('')
    setCanRetry(false)
    setScreen(next)
  }

  function returnToEntry(message = '') {
    membership.current = null
    reconnectDeadline.current = 0
    window.clearTimeout(reconnectTimer.current)
    driving.current = null
    round.current = 0
    setDashboard(false)
    setReconnecting(false)
    actionSequence.current = 0
    setStandings([])
    if (singlePlayer.current) {
      game.setState(singlePlayer.current, true)
      singlePlayer.current = null
    }
    changeScreen('entry')
    setTimed(undefined)
    setPlayerId(undefined)
    setCopied(false)
    setBusy(false)
    setError(message)
  }

  function receive(next: RoomSnapshot) {
    const current = membership.current
    if (current?.code !== next.code) return
    if (next.round !== round.current) {
      round.current = next.round
      setDashboard(false)
      driving.current = null
      actionSequence.current = 0
      clearDriveInput()
    }
    if ((next.phase === 'playing' || next.phase === 'paused') && !driving.current) {
      singlePlayer.current ??= game.getState()
      clearDriveInput()
      const player = next.players.find((item) => item.id === current.playerId)
      game.getState().reset()
      if (player) {
        driving.current = new DrivingSession(player.id, player.teamNumber, current.token,
          (command) => socket.current?.volatile.emit('rover:input', command))
        game.setState({ rover: driving.current.initialPose, teamColor: player.color, samples: [], model: [], rules: {} })
      }
    }
    if (next.phase !== 'playing' || driving.current?.isFrozen) clearDriveInput()
    driving.current?.setClock(roundTime(next))
    setTimed({ room: next, receivedAt: Date.now() })
  }

  function cancelConnection(next: Screen) {
    const client = socket.current
    socket.current = null
    window.clearTimeout(connectionTimer.current)
    client?.removeAllListeners()
    client?.disconnect()
    setBusy(false)
    changeScreen(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = new FormData(event.currentTarget)
    const value = (name: string) => String(values.get(name) ?? '').trim()
    const profile = { teamName: value('teamName'), schoolName: value('schoolName'), region: value('region'), color: value('color') }
    setError('')
    setCanRetry(false)
    const client = openCompetitionSocket()
    if (!client) {
      setError(connectionUnconfigured)
      return
    }
    setBusy(true)
    socket.current?.removeAllListeners()
    socket.current?.disconnect()
    socket.current = client
    function connectionFailed(message: string) {
      if (socket.current !== client) return
      window.clearTimeout(connectionTimer.current)
      client.disconnect()
      setBusy(false)
      setCanRetry(true)
      setError(message)
    }
    connectionTimer.current = window.setTimeout(() => connectionFailed(connectionFailure), connectionWindow)
    client.on('room:update', receive)
    client.on('mission:update', (update) => {
      if (update.code !== membership.current?.code || !driving.current) return
      if (update.state.interaction !== undefined || update.state.autoIndex !== undefined) clearDriveInput()
      game.setState(update.state)
    })
    client.on('mission:standings', (data) => {
      if (data.code === membership.current?.code) setStandings(data.standings)
    })
    client.on('rover:state', (frame) => {
      if (frame.code === membership.current?.code) driving.current?.receive(frame)
    })
    function resumeSession() {
      const session = membership.current
      if (socket.current !== client || !client.connected || !session) return
      client.timeout(4000).emit('room:reconnect', session, (failure, result) => {
        if (socket.current !== client || membership.current !== session) return
        if (!failure && result?.ok) {
          driving.current = null
          actionSequence.current = 0
          reconnectDeadline.current = 0
          window.clearTimeout(reconnectTimer.current)
          receive(result.data.room)
          setReconnecting(false)
        } else if ((!result || (!result.ok && result.error === 'The session is still connected.')) && Date.now() < reconnectDeadline.current) {
          window.setTimeout(resumeSession, 1200)
        } else {
          returnToEntry(result && !result.ok ? result.error : 'The session could not be restored.')
          client.disconnect()
        }
      })
    }
    client.on('room:removed', ({ code }) => {
      if (membership.current?.code !== code) return
      returnToEntry('The host removed your team.')
      client.disconnect()
    })
    client.on('disconnect', () => {
      if (!membership.current) return
      clearDriveInput()
      setReconnecting(true)
      driving.current?.setClock(driving.current.elapsed)
      if (!reconnectDeadline.current) {
        reconnectDeadline.current = Date.now() + 300_000
        reconnectTimer.current = window.setTimeout(() => {
          if (socket.current !== client || !membership.current) return
          returnToEntry('Your reconnect window expired.')
          client.disconnect()
        }, 300_000)
      }
    })
    client.on('connect', () => {
      if (membership.current) { resumeSession(); return }
      window.clearTimeout(connectionTimer.current)
      const done = (failure: Error | null, result?: Reply<Joined>) => {
        if (socket.current !== client) return
        if (failure || !result) {
          connectionFailed(connectionFailure)
          return
        }
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          client.disconnect()
          return
        }
        const { session, room: joinedRoom } = result.data
        membership.current = { ...session, code: joinedRoom.code }
        setPlayerId(session.playerId)
        receive(joinedRoom)
        changeScreen('room')
      }
      if (screen === 'host') {
        client.timeout(8000).emit('room:create', {
          ...profile, name: value('name'), maxPlayers: Number(value('maxPlayers')), durationMinutes: Number(value('durationMinutes')),
        }, done)
      } else {
        client.timeout(8000).emit('room:join', { ...profile, code: value('code').toUpperCase() }, done)
      }
    })
    client.connect()
  }

  function lobbyAction(action: 'ready' | 'start' | 'leave', ready = false) {
    const client = socket.current
    const session = membership.current
    if (!client || !session) return
    if (action === 'leave' && !client.connected) {
      returnToEntry()
      client.disconnect()
      return
    }
    setError('')
    const done = (failure: Error | null, result?: Reply) => {
      if (action === 'leave') {
        returnToEntry()
        client.disconnect()
      } else if (failure || !result?.ok) {
        setError(result && !result.ok ? result.error : 'The competition server did not respond.')
      }
    }
    const { token } = session
    if (action === 'ready') client.timeout(5000).emit('room:ready', { token, ready }, done)
    else if (action === 'start') client.timeout(5000).emit('room:start', { token }, done)
    else client.timeout(5000).emit('room:leave', { token }, done)
  }

  async function missionAction(action: MissionAction) {
    const client = socket.current
    const session = membership.current
    if (!client?.connected || !session) return
    try {
      const reply = await client.timeout(3500).emitWithAck('mission:action', {
        token: session.token, sequence: ++actionSequence.current, action,
      })
      if (reply.ok) return reply.data
    } catch {
      // Connection status handles transport interruptions.
    }
  }

  async function manage(action: HostAction) {
    const client = socket.current
    const session = membership.current
    if (!client?.connected || !session) return
    try {
      const result = await client.timeout(4000).emitWithAck('room:manage', { token: session.token, action })
      setError(result.ok ? '' : result.error)
    } catch { setError('The competition server did not respond.') }
  }

  async function exportResults(resultRound: number) {
    const client = socket.current
    const session = membership.current
    if (!client?.connected || !session || !room) return
    try {
      const result = await client.timeout(4000).emitWithAck('room:results', { token: session.token, round: resultRound })
      if (result.ok) downloadResults({ ...room, round: resultRound }, result.data)
      else setError(result.error)
    } catch { setError('The competition server did not respond.') }
  }

  const playing = screen === 'room' && (room?.phase === 'playing' || room?.phase === 'paused')
  const competition = playing && driving.current ? { driving: driving.current, players: room.players, standings, roomCode: room.code, paused: room.phase === 'paused', dashboardOpen: dashboard && room.hostId === playerId, reconnecting, action: missionAction } : undefined
  const single = screen === 'single'
  const me = room?.players.find((player) => player.id === playerId)
  const isHost = room?.hostId === playerId
  const hostControls = isHost && room && <HostDashboard room={room} standings={standings} manage={(action) => void manage(action)}
    start={() => lobbyAction('start')} exportResults={(resultRound) => void exportResults(resultRound)} />
  const notice = error && <p role="alert" className="lobby-error">{error}</p>

  return <>
    {children(!single && !playing, competition)}
    {single && <button className="competition-link" onClick={() => changeScreen('entry')}>Play options</button>}
    {playing && timed && <div className="competition-clock">
      <span>{room.name}</span><RoomClock {...timed} />
      {isHost && <button onClick={() => { clearDriveInput(); setDashboard(!dashboard) }}>Host dashboard</button>}
      <button onClick={() => lobbyAction('leave')}>Leave</button>
    </div>}
    {playing && reconnecting && <div className="scene-card reconnect-card" role="status">Reconnecting to the competition?</div>}
    {playing && dashboard && hostControls && <div className="panel-backdrop competition-backdrop">
      <section className="panel competition-panel" aria-label="Host dashboard">
        <div className="panel-actions"><button onClick={() => { clearDriveInput(); setDashboard(false) }}>Close</button></div>
        {hostControls}{notice}
      </section>
    </div>}
    {!single && !playing && <div className="panel-backdrop competition-backdrop">
      <section className="panel competition-panel" aria-label="ROVER X play options">
        {screen === 'entry' && <>
          <h2>ROVER X</h2>
          {notice}
          <div className="play-options">
            <button className="primary" onClick={() => changeScreen('single')}>Single Player</button>
            <button onClick={() => changeScreen('host')}>Host Competition</button>
            <button onClick={() => changeScreen('join')}>Join Competition</button>
          </div>
        </>}
        {(screen === 'host' || screen === 'join') && <>
          <h2>{screen === 'host' ? 'Host Competition' : 'Join Competition'}</h2>
          {busy && <div className="connection-screen">
            <div role="status"><strong>Connecting to competition</strong><p>{coldStartMessage}</p></div>
            <div className="play-options">
              <button type="button" onClick={() => cancelConnection(screen)}>Cancel</button>
              <button type="button" onClick={() => cancelConnection('single')}>Single Player</button>
            </div>
          </div>}
          <form className="competition-form" hidden={busy} onSubmit={submit}>
            {screen === 'host' ? <>
              <label>Competition name<input name="name" required maxLength={60} /></label>
              <label>Maximum players<input name="maxPlayers" type="number" min={2} max={8} defaultValue={8} required /></label>
              <label>Mission duration (minutes)<input name="durationMinutes" type="number" min={1} max={120} defaultValue={20} required /></label>
            </> : <label>Room code<input name="code" className="room-code-input" required minLength={6} maxLength={6} autoCapitalize="characters" /></label>}
            <TeamFields />
            {notice}
            <div className="play-options">
              <button type="submit" className="primary">
                {canRetry ? 'Retry connection' : screen === 'host' ? 'Create room' : 'Join room'}
              </button>
              <button type="button" onClick={() => cancelConnection('entry')}>Back</button>
              {error && <button type="button" onClick={() => cancelConnection('single')}>Single Player</button>}
            </div>
          </form>
        </>}
        {screen === 'room' && room && <>
          <h2>{room.name}</h2>
          {room.phase === 'finished' ? <>
            <p role="status">Round {room.round} complete.</p>
            <CompetitionRankings standings={standings} playerId={playerId} ended />
          </> : <>
            <div className="lobby-code"><span>Room code <strong>{room.code}</strong></span>
              <button onClick={async () => {
                try { await navigator.clipboard.writeText(room.code); setCopied(true); setError('') }
                catch { setError('Copy unavailable. Select the room code to copy it manually.') }
              }}>{copied ? 'Copied' : 'Copy code'}</button></div>
            <p>{room.players.length} / {room.maxPlayers} teams · {room.durationMinutes} min</p>
            <ul className="lobby-teams">{room.players.map((player) => <li key={player.id}>
              <span className="team-swatch" style={{ backgroundColor: player.color }} />
              <span><strong>{player.teamName}{room.hostId === player.id ? ' · Host' : ''}</strong>
                <small>{player.schoolName} · {player.region}</small></span>
              <span>{!player.connected ? 'Disconnected' : player.ready ? 'Ready' : 'Not ready'}</span>
            </li>)}</ul>
          </>}
          {hostControls}
          {reconnecting && <p role="status">Reconnecting to the competition?</p>}
          {notice}
          {room.phase === 'countdown' && timed && <RoomClock {...timed} />}
          <div className="play-options">
            {room.phase === 'waiting' && <>
              <button onClick={() => lobbyAction('ready', !me?.ready)}>{me?.ready ? 'Unready' : 'Ready'}</button>
            </>}
            <button onClick={() => lobbyAction('leave')}>Leave room</button>
          </div>
        </>}
      </section>
    </div>}
  </>
}
