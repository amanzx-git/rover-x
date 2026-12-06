import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { drivingViews, game, type DrivingView } from '../state/game'
import { clearDriveInput, setTouchDirection, type Direction } from '../controls/input'
import { teamColors, teams } from '../config/game'
import { CompetitionIdentity, type Competition } from '../multiplayer/Multiplayer'
import { CompetitionRankings } from '../multiplayer/CompetitionRankings'
import { VisualChallenge } from './VisualChallenge'
import type { Aim } from '../gameplay/ballToss'
import { challenges, puzzles } from '../config/puzzles'
import { missionGoal, missionPercent } from '../gameplay/mission'
import { observations, recognize, ruleActions, type Observation, type RuleAction } from '../gameplay/training'

const arrows: { direction: Direction; symbol: string; label: string }[] = [
  { direction: 'up', symbol: '↑', label: 'Accelerate' },
  { direction: 'left', symbol: '←', label: 'Steer left' },
  { direction: 'down', symbol: '↓', label: 'Reverse' },
  { direction: 'right', symbol: '→', label: 'Steer right' },
]
const viewNames = { follow: 'Follow', overview: 'Overview', close: 'Close-up', onboard: 'Onboard' }

function Training({ competition }: { competition?: Competition }) {
  const { samples, model, rules } = useStore(game, useShallow((s) => ({ samples: s.samples, model: s.model, rules: s.rules })))
  const [observation, setObservation] = useState<Observation>(observations[0])
  const [label, setLabel] = useState<Observation>(observations[0])
  const [result, setResult] = useState('')
  const actions = game.getState()
  return <>
    <h2>AI training lab</h2>
    <p>Simulated recognition matches a scene to the labels you capture. The autonomous lane uses your trained labels to run IF–THEN rules.</p>
    <div className="training-inputs">
      <label>Sample scene<select value={observation} onChange={(event) => { setObservation(event.target.value as Observation); setResult('') }}>
        {observations.map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label>Assign label<select value={label} onChange={(event) => setLabel(event.target.value as Observation)}>
        {observations.map((item) => <option key={item}>{item}</option>)}
      </select></label>
    </div>
    <div className="button-row">
      <button onClick={() => competition ? void competition.action({ type: 'capture', sample: { observation, label } }) : actions.capture({ observation, label })}>Capture sample</button>
      <button disabled={!samples.length} onClick={() => { competition ? void competition.action({ type: 'train' }) : actions.train(); setResult('') }}>Train</button>
      <button disabled={!model.length} onClick={() => setResult(recognize(model, observation) ?? 'No matching sample')}>Test recognition</button>
    </div>
    <p role="status">{samples.length} captured · {model.length} trained{result && ' · Result: ' + result}</p>
    <div className="rules">
      {observations.map((item) => <label key={item}><span>If {item.toLowerCase()} is detected</span><select
        aria-label={'Action for ' + item} value={rules[item] ?? ''}
        onChange={(event) => {
          const action = (event.target.value || undefined) as RuleAction | undefined
          if (competition) void competition.action({ type: 'rule', observation: item, action })
          else actions.setRule(item, action)
        }}>
        <option value="">Follow route</option>
        {ruleActions.map((action) => <option key={action}>{action}</option>)}
      </select></label>)}
    </div>
    <small>Railway safety stops take priority.</small>
  </>
}

function Rankings() {
  const { score, progress, color } = useStore(game, useShallow((s) => ({ score: s.score, progress: s.progress, color: s.teamColor })))
  const rows = teams.map((team, index) => index === 0 ? { ...team, score, progress: missionPercent(progress), color }
    : { ...team, progress: Math.round(team.progress / (puzzles.length + 9) * 100) })
  const [animate, setAnimate] = useState(false)
  const order = [...rows].sort((a, b) => b.score - a.score || b.progress - a.progress)
  useEffect(() => {
    const timer = window.setTimeout(() => setAnimate(true), 80)
    return () => window.clearTimeout(timer)
  }, [])
  return <>
    <h2>Interschool championship</h2>
    <p>Fictional school teams · Simulated scores</p>
    <div className="rank-label" aria-hidden="true"><span>School team</span><span>Mission</span><span>Score</span></div>
    <ol className="rankings" aria-label="School team rankings">
      {(animate ? order : [...rows.slice(1), rows[0]]).map((team, rank) => {
        return <li key={team.name} style={{ transform: `translateY(${rank * 100}%)`, borderLeftColor: team.color }}>
          <span className="place">{rank + 1}</span>
          <div><strong>{team.name}{team.name === teams[0].name ? ' · You' : ''}</strong><small>{team.school} · {team.region}</small></div>
          <span>{team.progress}%</span><strong>{team.score}</strong>
        </li>
      })}
    </ol>
  </>
}

function Laptop({ label, children }: { label: string; children: React.ReactNode }) {
  const score = useStore(game, (s) => s.score)
  return <section className="mission-card laptop" aria-label={label}>
    <div className="laptop-screen">
      <div className="laptop-bar"><strong>ROVER X / Mission Control</strong><span>{score} XP</span></div>
      <div className="laptop-content">{children}</div>
    </div>
    <div className="laptop-base" aria-hidden="true" />
  </section>
}

function MissionCard({ competition }: { competition?: Competition }) {
  const { interaction, hits, paused } = useStore(game, useShallow((s) => ({ interaction: s.interaction, hits: s.hits, paused: s.paused })))
  const actions = game.getState()
  if (!interaction) return null
  const locked = paused || Boolean(competition?.paused || competition?.reconnecting)
  const { index, step = 0, type } = interaction
  if (type === 'disabled') return <div className="scene-card disabled-card" role="status">
    <strong>Rover disabled</strong><div>Returning to {actions.checkpoint ? 'the saved checkpoint' : 'the starting bay'}?</div>
  </div>
  if (type === 'scan' || type === 'showcase' || type === 'reveal') {
    return <div className="scene-card" role="status">
      <strong>{type === 'showcase' ? 'Meet the competition rover'
        : type === 'scan' ? (index === undefined ? 'Scanning ball-toss QR' : 'Scanning QR 0' + (index + 1))
          : missionGoal(actions.progress).text}</strong>
      {type === 'scan' && <div className="scan-track"><span style={{ animationPlayState: locked ? 'paused' : 'running' }} /></div>}
    </div>
  }
  if (type === 'target') return <BallTossControls hits={hits.length} competition={competition} />
  if (type === 'victory') return <section className="mission-card victory">
    <small>Mission complete</small><h2>Competition run complete</h2>
    <p>{competition?.players.find((player) => player.id === competition.driving.playerId)?.teamName ?? teams[0].name} ? {actions.score} XP</p>
    <button className="primary" onClick={() => competition ? actions.setPanel('leaderboard') : actions.continueMission()}>Show school rankings</button>
  </section>
  if (index === undefined) return null
  const puzzle = puzzles[index]
  const kind = puzzle.steps[step]
  const challenge = challenges[kind]
  return <Laptop label="Mission puzzle">
    <small>QR 0{index + 1} ? {type === 'reward' ? 'Checkpoint complete' : challenge.subject}{puzzle.steps.length > 1 && type !== 'reward' ? ' ? ' + (step + 1) + ' / ' + puzzle.steps.length : ''}</small>
    <h2>{type === 'reward' ? 'Challenge complete' : challenge.title}</h2>
    {type === 'reward' ? <>
      <p role="status">{puzzle.reward}</p>
      <button className="primary" disabled={locked} onClick={() => competition ? void competition.action({ type: 'continue' }) : actions.continueMission()}>Reveal next destination</button>
    </> : <VisualChallenge key={kind} kind={kind} paused={locked} submit={competition ? async (choice) => (await competition.action({ type: 'answer', index, step, choice }))?.correct : actions.answer} />}
  </Laptop>
}

const sliders: { key: keyof Aim; label: string; min: number; max: number; unit: string }[] = [
  { key: 'yaw', label: 'Horizontal aim', min: -34, max: 34, unit: '?' },
  { key: 'pitch', label: 'Vertical angle', min: 8, max: 53, unit: '?' },
  { key: 'power', label: 'Power', min: 15, max: 100, unit: '%' },
]

function BallTossControls({ hits, competition }: { hits: number; competition?: Competition }) {
  const { aim, inFlight, paused } = useStore(game, useShallow((s) => ({ aim: s.aim, inFlight: Boolean(s.ball), paused: s.paused })))
  const { fire, setAim } = game.getState()
  const locked = paused || competition?.paused || competition?.reconnecting
  return <div className="toss-laptop"><Laptop label="Virtual ball toss">
    <h2>Virtual ball toss</h2>
    <p>{hits === 3 ? 'All three plates cleared. Next destination unlocked.' : 'Aim the foam ball at the three numbered plates.'}</p>
    {sliders.map(({ key, label, min, max, unit }) => <label key={key}>
      <span>{label}</span><input type="range" min={min} max={max} value={aim[key]} disabled={locked || inFlight || hits === 3}
        onChange={(event) => setAim({ ...aim, [key]: Number(event.target.value) })} />
      <output>{aim[key]}{unit}</output>
    </label>)}
    <div className="toss-footer"><button className="primary" disabled={locked || inFlight || hits === 3} onClick={() => competition ? void competition.action({ type: 'fire', aim }) : fire()}>
      {inFlight ? 'Ball in flight' : 'Toss ball'}
    </button><strong role="status">{hits} / 3 plates</strong></div>
  </Laptop></div>
}

export function Overlay({ competition }: { competition?: Competition }) {
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement))
  const [fullscreenError, setFullscreenError] = useState(false)
  const hud = useStore(game, useShallow((s) => ({
    health: Math.ceil(s.health), energy: Math.ceil(s.energy), score: s.score, progress: s.progress, view: s.view,
    color: s.teamColor, guided: s.guided, paused: s.paused, panel: s.panel, near: s.near,
    disabled: s.interaction?.type === 'disabled',
    checkpointSaved: s.clock < s.savedUntil,
    lastNotice: s.clock < (s.scoreNotices.at(-1)?.until ?? 0) ? s.scoreNotices.at(-1) : undefined,
    charging: s.charging, crossing: s.railWaiting, auto: s.autoIndex >= 0, autoNotice: s.autoNotice,
  })))
  const actions = game.getState()
  const goal = missionGoal(hud.progress)
  const mode = competition?.paused ? 'Paused' : hud.disabled ? 'Rover disabled' : hud.paused ? 'Demo paused' : hud.charging ? 'Charging' : hud.auto ? 'Autonomous' : hud.guided ? 'Guided demo' : 'Manual'
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement))
    const shortcut = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.matches('select, input, textarea, [contenteditable]'))) return
      if (event.code === 'KeyE' && !game.getState().panel && !competition?.dashboardOpen && !competition?.paused && !competition?.reconnecting) {
        if (competition) void competition.action({ type: 'scan' })
        else game.getState().interact()
      }
      if (event.code === 'KeyC') {
        const state = game.getState()
        if (!state.panel) state.setView(drivingViews[(drivingViews.indexOf(state.view) + 1) % drivingViews.length])
      }
    }
    document.addEventListener('fullscreenchange', sync)
    window.addEventListener('keydown', shortcut)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      window.removeEventListener('keydown', shortcut)
    }
  }, [competition])

  async function toggleFullscreen(enterOnly = false) {
    setFullscreenError(false)
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      else if (!enterOnly) await document.exitFullscreen()
    } catch { setFullscreenError(true) }
  }

  return <>
    <header className="identity">
      <span className="identity-mark" aria-hidden="true"><span /></span>
      <div><h1>ROVER X</h1><p>STEM robotics arena</p></div>
    </header>
    <div className="actions">
      {!competition && <button onClick={() => { clearDriveInput(); actions.reset() }}>Reset</button>}
      <button onClick={() => void toggleFullscreen()} disabled={!document.fullscreenEnabled}>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
      {fullscreenError && !hud.panel && <span role="status" className="fullscreen-status">Fullscreen unavailable</span>}
    </div>
    <aside className="hud" aria-label="Mission status">
      {competition && <CompetitionIdentity competition={competition} />}
      <div className="hud-top"><span className="mode" style={{ borderColor: hud.color }}>{mode}</span><strong>{hud.score} XP</strong></div>
      <div className="meters">
        <label>Health <span>{hud.health}%</span><progress max="100" value={hud.health} /></label>
        <label>Virtual battery <span>{hud.energy}%</span><progress max="100" value={hud.energy} /></label>
      </div>
      <div className="objective"><small>Objective</small><strong>{goal.text}</strong><span>Checkpoints {hud.progress.checkpoints} / {puzzles.length}</span></div>
      {hud.crossing && <p className="rail-status" role="status">Crossing closed · Wait for green</p>}
      {hud.auto && <p className="auto-status">{hud.autoNotice}</p>}
      {hud.checkpointSaved && <p className="checkpoint-saved" role="status">Checkpoint saved</p>}
      {hud.lastNotice && <div className="score-notice" key={hud.lastNotice.id} role="status"
        data-loss={hud.lastNotice.delta < 0}>
        {hud.lastNotice.delta > 0 ? '+' : ''}{hud.lastNotice.delta} XP ? {hud.lastNotice.label}
      </div>}
      {hud.near && !hud.paused && !competition?.paused && !competition?.reconnecting && <button className="primary" onClick={() => competition ? void competition.action({ type: 'scan' }) : actions.interact()}>Scan QR ? E</button>}
    </aside>
    <nav className="arena-tools" aria-label="Arena tools">
      <label>Camera<select value={hud.view} onChange={(e) => { actions.setView(e.target.value as DrivingView); e.target.blur() }}>
        {drivingViews.map((view) => <option key={view} value={view}>{viewNames[view]}</option>)}
      </select></label>
      {!competition && <label>Team colour<select value={hud.color} onChange={(e) => { actions.setTeamColor(e.target.value); e.target.blur() }}>
        {teamColors.map((color, index) => <option key={color} value={color}>{['Teal', 'Blue', 'Orange', 'Purple', 'Gold'][index]}</option>)}
      </select></label>}
      <button onClick={() => { clearDriveInput(); actions.setPanel('training') }}>AI lab</button>
      <button onClick={() => { clearDriveInput(); actions.setPanel('leaderboard') }}>Rankings</button>
    </nav>
    {!competition && <div className="guide">
      {hud.guided ? <>
        <button onClick={actions.pauseGuide}>{hud.paused ? 'Resume' : 'Pause'}</button>
        <button disabled={hud.disabled} onClick={actions.skipGuide}>Skip stage</button>
        <button disabled={hud.disabled || hud.progress.finished} onClick={() => actions.deplete('health')}>Deplete health</button>
        <button disabled={hud.disabled || hud.progress.finished} onClick={() => actions.deplete('energy')}>Deplete energy</button>
        <button onClick={() => { clearDriveInput(); actions.stopGuide() }}>Manual driving</button>
      </> : <button className="primary" onClick={() => { clearDriveInput(); actions.startGuide() }}>Start Guided Demo</button>}
    </div>}
    <div className="controls" aria-label="Drive with WASD or arrow keys. C cycles cameras.">
      <span className="control-label">Drive</span>
      <span className="key-group" aria-hidden="true">{['W', 'A', 'S', 'D'].map((key) => <kbd key={key}>{key}</kbd>)}</span>
      <span className="controls-or" aria-hidden="true">or</span>
      <span className="key-group" aria-hidden="true">{arrows.map(({ symbol }) => <kbd key={symbol}>{symbol}</kbd>)}</span>
    </div>
    <div className="touch-controls" role="group" aria-label="Rover driving controls">
      {arrows.map(({ direction, symbol, label }) => <button key={direction} disabled={hud.disabled} aria-label={label} className={direction}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          setTouchDirection(event.pointerId, direction)
        }}
        onPointerUp={(event) => setTouchDirection(event.pointerId)}
        onPointerCancel={(event) => setTouchDirection(event.pointerId)}
        onLostPointerCapture={(event) => setTouchDirection(event.pointerId)}>{symbol}</button>)}
    </div>
    <MissionCard competition={competition} />
    {hud.panel && <div className={'panel-backdrop ' + (hud.panel === 'broadcast' ? 'broadcast' : '')}>
      <section className="panel" role="dialog" aria-modal="true" aria-label={hud.panel === 'training' ? 'AI training lab' : 'School rankings'}>
        <div className="panel-actions">
          {!competition && hud.panel === 'leaderboard' && <button onClick={() => { actions.setPanel('broadcast'); void toggleFullscreen(true) }}>TV broadcast</button>}
          <button onClick={() => {
            if (hud.panel === 'broadcast' && document.fullscreenElement) void toggleFullscreen()
            actions.setPanel(hud.panel === 'broadcast' ? 'leaderboard' : null)
          }}>{hud.panel === 'broadcast' ? 'Exit TV mode' : 'Close'}</button>
        </div>
        {hud.panel === 'training' ? <Training competition={competition} /> : competition ? <>
          <h2>Live competition rankings</h2>
          <CompetitionRankings standings={competition.standings} playerId={competition.driving.playerId} />
        </> : <Rankings />}
        {fullscreenError && hud.panel === 'broadcast' && <small role="status">Browser fullscreen unavailable</small>}
      </section>
    </div>}
  </>
}
