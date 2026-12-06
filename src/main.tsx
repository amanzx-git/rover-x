import { createRoot } from 'react-dom/client'
import { GameScene } from './scene/GameScene'
import { useDriveInput } from './controls/input'
import { Overlay } from './ui/Overlay'
import { Spectator } from './multiplayer/Spectator'
import { Multiplayer } from './multiplayer/Multiplayer'
import './style.css'

function App() {
  useDriveInput()

  return (
    <main className="game" aria-label="ROVER X driving game">
      <Multiplayer>{(suspended, competition) => <>
        <GameScene suspended={suspended} competition={competition} />
        {!suspended && <Overlay competition={competition} />}
      </>}</Multiplayer>
    </main>
  )
}

const watching = window.location.pathname.replace(/\/$/, '') === '/spectate'
const code = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase() ?? ''
createRoot(document.getElementById('root')!).render(watching ? <Spectator code={code} /> : <App />)

