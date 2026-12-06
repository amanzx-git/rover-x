import { useEffect, useState } from 'react'
import { challenges, type ChallengeKind } from '../config/puzzles'

const tiles = ['●', '▲', '■', '◆']
const routeCells = ['wall', 'wall', 'flag', 'wall', 'wall', 'open', 'start', 'open', 'open']
const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]]

function routePosition(steps: number[]) {
  let x = 0
  let y = 2
  for (const step of steps) {
    const [dx, dy] = directions[step]
    const nextX = x + dx
    const nextY = y + dy
    if (nextX < 0 || nextX >= 3 || nextY < 0 || nextY >= 3 || routeCells[nextY * 3 + nextX] === 'wall') break
    x = nextX
    y = nextY
  }
  return y * 3 + x
}

function MemoryTiles({ sequence, onPick }: { sequence: readonly number[]; onPick: (value: number) => void }) {
  const [beat, setBeat] = useState(0)
  const playing = beat < sequence.length * 2
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => setBeat(beat + 1), beat % 2 === 0 ? 570 : 210)
    return () => window.clearTimeout(timer)
  }, [beat, playing])
  return <div className="challenge-options" role="group" aria-label={playing ? 'Watch the sequence' : 'Repeat the sequence'}>
    {tiles.map((tile, i) => <button key={tile} type="button" disabled={playing}
      className={playing && beat % 2 === 0 && sequence[beat / 2] === i ? 'lit-tile' : ''}
      onClick={() => onPick(i)}>{tile}</button>)}
  </div>
}

export function VisualChallenge({ kind, paused, submit }: {
  kind: ChallengeKind; paused: boolean; submit: (choice: readonly number[]) => boolean | Promise<boolean | undefined>
}) {
  const challenge = challenges[kind]
  const [selection, setSelection] = useState<number[]>([])
  const [piece, setPiece] = useState<number>()
  const [round, setRound] = useState(0)
  const [wrong, setWrong] = useState(false)
  const [pending, setPending] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const chosen = selection[0]
  const complete = selection.length === challenge.solution.length
  const append = (value: number) => setSelection((steps) => steps.length < challenge.solution.length ? [...steps, value] : steps)
  const reset = () => { setSelection([]); setPiece(undefined); setWrong(false); setUnavailable(false); setRound(round + 1) }
  const pick = (value: number) => setSelection([value])

  return <form onSubmit={async (event) => {
    event.preventDefault()
    if (!complete || paused || pending) return
    setPending(true)
    const correct = await submit(selection)
    setWrong(correct === false)
    setUnavailable(correct === undefined)
    setPending(false)
  }}>
    <p>{challenge.objective}</p>
    <fieldset className="challenge" disabled={paused || pending}>
      {kind === 'circuit' && <>
        <div className={'circuit-board' + (chosen === 0 ? ' conducting' : '')}>
          <span aria-label="Battery">− ▰ +</span>
          <span className="lamp" aria-label="Lamp">⊗</span>
          <button type="button" className="wire-gap" data-filled={chosen !== undefined} aria-label="Place component in circuit gap"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const value = event.dataTransfer.getData('application/x-rover-component')
              if (value === '0' || value === '1') pick(Number(value))
            }}
            onClick={() => { if (piece !== undefined) pick(piece) }}>
            {chosen === undefined ? 'Place here' : challenge.options[chosen]}
          </button>
        </div>
        <div className="challenge-options">{challenge.options.map((label, i) => <button key={label} type="button"
          draggable={!paused} aria-pressed={piece === i} onClick={() => setPiece(i)}
          onDragStart={(event) => event.dataTransfer.setData('application/x-rover-component', String(i))}>{label}</button>)}</div>
      </>}
      {kind === 'gears' && <div className="gear-train" aria-label="Three meshed gears. A rotates clockwise.">
        {['A', 'B', 'C'].map((label, i) => <span key={label}><b className={i === 2 && chosen === undefined ? '' : i === 1 || (i === 2 && chosen === 0) ? 'gear reverse' : 'gear'}>⚙</b>{label}</span>)}
      </div>}
      {kind === 'pattern' && <div className="tile-pattern" aria-label="Circle, triangle, square, circle, triangle, blank">
        {[0, 1, 2, 0, 1].map((value, i) => <span key={i}>{tiles[value]}</span>)}<span>{chosen === undefined ? '?' : tiles[chosen]}</span>
      </div>}
      {kind === 'memory' && <MemoryTiles key={round} sequence={challenge.solution} onPick={append} />}
      {kind === 'lever' && <svg className="challenge-figure" viewBox="0 0 300 105" role="img" aria-label="Three blocks on the left and two movable blocks on the right">
        <path d="M150 57 L135 94 H165 Z" fill="#ae8663" />
        <g className="lever-beam" style={{ transform: 'rotate(' + (chosen === undefined ? -9 : (chosen - 2) * 5) + 'deg)' }}>
          <rect x="35" y="53" width="235" height="8" rx="4" fill="#586d60" />
          {[1, 2, 3, 4].map((mark) => <text key={mark} x={150 + mark * 26} y="76" textAnchor="middle">{mark}</text>)}
          {[0, 1, 2].map((block) => <rect key={block} x="88" y={41 - block * 12} width="20" height="11" rx="2" fill="#a56547" />)}
          {[0, 1].map((block) => <rect key={block} x={140 + (chosen === undefined ? 1 : chosen + 1) * 26} y={41 - block * 12} width="20" height="11" rx="2" fill="#426c9c" />)}
        </g>
      </svg>}
      {kind === 'shapes' && <>
        <svg className="challenge-figure" viewBox="0 0 270 110" role="img" aria-label="A half-filled square and a triangle that can rotate">
          <rect x="31" y="15" width="80" height="80" fill="none" stroke="#586d60" strokeDasharray="5 4" />
          <path d="M31 15 H111 L31 95 Z" fill="#527e75" />
          <path className="loose-shape" d="M159 15 H239 L159 95 Z" fill="#b86f4e"
            style={{ transform: chosen === 2 ? 'translateX(-128px) rotate(180deg)' : 'rotate(' + (chosen ?? 0) * 90 + 'deg)' }} />
        </svg>
        <div className="challenge-options"><button type="button" onClick={() => pick(((chosen ?? 0) + 3) % 4)}>↺ Rotate left</button>
          <button type="button" onClick={() => pick(((chosen ?? 0) + 1) % 4)}>↻ Rotate right</button></div>
      </>}
      {kind === 'route' && <div className="route-grid" aria-label="Three by three route grid. Start at bottom left and reach the top right.">
        {routeCells.map((tile, i) => <span key={i} className={tile} aria-label={tile}>
          {routePosition(selection) === i ? '▣' : tile === 'flag' ? '⚑' : tile === 'wall' ? '×' : ''}
        </span>)}
      </div>}
      {kind === 'cargo' && <>
        <svg className="challenge-figure" viewBox="0 0 270 100" role="img" aria-label="Two matching flat round ends and a curved side">
          <circle cx="58" cy="45" r="22" fill="#9caccd" /><circle cx="116" cy="45" r="22" fill="#9caccd" />
          <path d="M159 29 Q187 16 223 29 V64 Q187 51 159 64 Z" fill="#527e75" />
          <text x="87" y="86" textAnchor="middle">Flat ends</text><text x="191" y="86" textAnchor="middle">Curved side</text>
        </svg>
        <div className="challenge-options">{challenge.options.map((label, i) => <button key={label} type="button"
          aria-pressed={chosen === i} onClick={() => pick(i)}><i aria-hidden="true" className={['cube-shape', 'cone-shape', 'cylinder-shape'][i]} />{label}</button>)}</div>
      </>}
      {(kind === 'gears' || kind === 'pattern' || kind === 'lever' || kind === 'route') &&
        <div className="challenge-options">{challenge.options.map((label, i) => <button key={label} type="button"
          aria-pressed={kind === 'route' ? undefined : chosen === i} onClick={() => kind === 'route' ? append(i) : pick(i)}>{label}</button>)}</div>}
      {(kind === 'route' || kind === 'memory') && <output className="sequence-queue" aria-label="Your sequence">
        {Array.from({ length: challenge.solution.length }, (_, i) => <span key={i}>{challenge.options[selection[i]] ?? '·'}</span>)}
        <button type="button" disabled={!selection.length} onClick={() => setSelection(selection.slice(0, -1))}>Undo</button>
      </output>}
      <div className="challenge-actions">
        <button className="primary" disabled={!complete}>Submit</button>
        <button type="button" onClick={reset}>{kind === 'memory' ? 'Reset and replay' : 'Reset'}</button>
      </div>
    </fieldset>
    {unavailable && <p role="status">Submission unavailable. Try again.</p>}
    {wrong && <p role="status">Try again. {challenge.hint}</p>}
  </form>
}
