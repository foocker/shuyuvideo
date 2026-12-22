import './build.mjs'
import electron from 'electron'
import { spawn } from 'node:child_process'

// Electron hosts such as editors may set this for their integrated terminal.
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const target = process.argv.includes('--smoke') ? 'studio/smoke.cjs' : 'studio/desktop.cjs'
const app = spawn(electron, [target], { stdio: 'inherit', env, windowsHide: target.endsWith('smoke.cjs') })
app.on('exit', (code) => {
  process.exitCode = code ?? 1
})
