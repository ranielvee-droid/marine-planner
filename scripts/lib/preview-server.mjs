/**
 * Start `vite preview` for the built app and stop it reliably.
 *
 * Vite is launched with the current Node binary (not through `npx`), so `stop()` signals the
 * server process itself instead of an npx wrapper that would leave vite orphaned on the port.
 * If the server exits before it answers (typically: the port is already taken, `--strictPort`),
 * start fails with that reason instead of silently talking to whatever else holds the port.
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Resolve vite's CLI entry from the project's node_modules. */
export function viteBin(root = ROOT) {
  const require = createRequire(join(root, 'package.json'))
  return join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js')
}

/**
 * @param {{ port?: number, root?: string, timeoutMs?: number, probe?: (url: string) => Promise<boolean>, spawnFn?: typeof spawn }} [opts]
 * @returns {Promise<{ base: string, stop: () => void }>}
 */
export async function startPreview(opts = {}) {
  const port = opts.port ?? 4173
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`invalid port "${opts.port}"`)
  const root = opts.root ?? ROOT
  const timeoutMs = opts.timeoutMs ?? 30_000
  const probe = opts.probe ?? defaultProbe
  const spawnFn = opts.spawnFn ?? spawn
  const base = `http://localhost:${port}`

  const child = spawnFn(process.execPath, [viteBin(root), 'preview', '--port', String(port), '--strictPort'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  // Vite announces its URL once it listens; only then is the port known to be ours.
  let stdout = ''
  let announced = false
  child.stdout?.on('data', (d) => {
    if (announced) return
    stdout = (stdout + String(d)).slice(-4000)
    announced = announcesPort(stdout, port)
  })
  let stderr = ''
  child.stderr?.on('data', (d) => { stderr = (stderr + String(d)).slice(-2000) })
  let exited = null
  child.on('exit', (code, signal) => { exited = { code, signal } })
  child.on('error', (e) => { exited = { code: null, signal: null, error: e } })

  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    process.off('exit', stop)
    if (exited === null) child.kill('SIGTERM')
  }
  // Never leave a server behind if the caller crashes or exits early.
  process.on('exit', stop)

  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (exited) {
      stop()
      const why = exited.error ? exited.error.message : `exit code ${exited.code ?? exited.signal}`
      throw new Error(`vite preview stopped before it was ready (${why}); is port ${port} already in use?${stderr ? `\n${stderr.trim()}` : ''}`)
    }
    if (announced && (await probe(base))) return { base, stop }
    await new Promise((r) => setTimeout(r, 250))
  }
  stop()
  throw new Error(`vite preview at ${base} did not answer within ${Math.round(timeoutMs / 1000)} s`)
}

/** True once vite's startup banner names `port` (colour codes stripped). Exported for tests. */
export function announcesPort(output, port) {
  // eslint-disable-next-line no-control-regex -- stripping ANSI colour codes is the point
  const plain = String(output).replace(/\u001b\[[0-9;]*m/g, '')
  return new RegExp(`(localhost|127\\.0\\.0\\.1|\\[::1\\]):${port}(?!\\d)`).test(plain)
}

/** Only the preview origin itself (and inline data:/blob: URLs) may load while offline. */
export function isLocalRequest(url, base) {
  if (url.startsWith('data:') || url.startsWith('blob:')) return true
  try {
    return new URL(url).origin === new URL(base).origin
  } catch {
    return false
  }
}

async function defaultProbe(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(2000) })
    return r.ok
  } catch {
    return false
  }
}
