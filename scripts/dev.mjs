import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const tsc = 'server/node_modules/typescript/bin/tsc'
const vite = 'node_modules/vite/bin/vite.js'
const children = new Set()
let stopping = false

function stop(code) {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill()
  process.exitCode = code
}

function start(args) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' })
  children.add(child)
  child.once('error', (error) => { console.error(error.message); stop(1) })
  child.once('exit', () => children.delete(child))
  return child
}

process.on('SIGINT', () => stop(130))
process.on('SIGTERM', () => stop(143))

if (!existsSync(new URL('../' + tsc, import.meta.url)) || !existsSync(new URL('../' + vite, import.meta.url))) {
  console.error('Install dependencies with npm ci and npm ci --prefix server first.')
  process.exitCode = 1
} else {
  start([tsc, '-p', 'server/tsconfig.json']).once('exit', (code) => {
    if (stopping) return
    if (code !== 0) { stop(code ?? 1); return }
    const backend = start(['--env-file-if-exists=server/.env', 'server/dist/server/index.js'])
    const frontend = start([vite, '--strictPort'])
    for (const child of [backend, frontend]) child.once('exit', (status) => stop(status ?? 1))
  })
}
