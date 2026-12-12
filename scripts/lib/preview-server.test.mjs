import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { startPreview, announcesPort, isLocalRequest, viteBin } from './preview-server.mjs'

/** A fake child process: emits stdout banners / exit on demand, records kill(). */
function fakeSpawn(script) {
  const calls = []
  const spawnFn = (cmd, args) => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.killed = []
    child.kill = (sig) => { child.killed.push(sig); setImmediate(() => child.emit('exit', null, sig)) }
    calls.push({ cmd, args, child })
    setImmediate(() => script(child))
    return child
  }
  return { spawnFn, calls }
}

test('viteBin resolves the installed vite CLI', () => {
  assert.ok(existsSync(viteBin()), viteBin())
})

test('announcesPort matches the banner for the exact port, with or without colour codes', () => {
  assert.equal(announcesPort('  ➜  Local:   http://localhost:\u001b[1m4173\u001b[22m/', 4173), true)
  assert.equal(announcesPort('Local: http://127.0.0.1:4173/', 4173), true)
  assert.equal(announcesPort('Local: http://localhost:41730/', 4173), false)
  assert.equal(announcesPort('Port 4173 is in use', 4173), false)
  assert.equal(announcesPort('', 4173), false)
})

test('isLocalRequest allows only the preview origin and inline URLs', () => {
  const base = 'http://localhost:4173'
  assert.equal(isLocalRequest('http://localhost:4173/assets/a.js', base), true)
  assert.equal(isLocalRequest('data:image/png;base64,AA', base), true)
  assert.equal(isLocalRequest('blob:http://localhost:4173/uuid', base), true)
  assert.equal(isLocalRequest('http://localhost:41730/x', base), false)
  assert.equal(isLocalRequest('http://localhost:4173@evil.example/x', base), false)
  assert.equal(isLocalRequest('https://localhost:4173/x', base), false)
  assert.equal(isLocalRequest('https://fonts.example/x.woff2', base), false)
  assert.equal(isLocalRequest('not a url', base), false)
})

test('startPreview resolves once the banner names the port and the probe answers; stop() kills once', async () => {
  const { spawnFn, calls } = fakeSpawn((c) => c.stdout.emit('data', 'Local: http://localhost:4199/\n'))
  const server = await startPreview({ port: 4199, spawnFn, probe: async () => true, timeoutMs: 2000 })
  assert.equal(server.base, 'http://localhost:4199')
  assert.equal(calls[0].cmd, process.execPath, 'runs vite with node directly, not through npx')
  assert.deepEqual(calls[0].args.slice(1), ['preview', '--port', '4199', '--strictPort'])
  server.stop()
  server.stop()
  assert.deepEqual(calls[0].child.killed, ['SIGTERM'])
})

test('startPreview does not trust another server already on the port (no banner from our child)', async () => {
  // The probe succeeds (someone else answers) but our vite exits: port in use.
  const { spawnFn } = fakeSpawn((c) => { c.stderr.emit('data', 'Error: Port 4199 is already in use'); c.emit('exit', 1, null) })
  await assert.rejects(startPreview({ port: 4199, spawnFn, probe: async () => true, timeoutMs: 2000 }), /stopped before it was ready \(exit code 1\).*already in use/s)
})

test('startPreview times out and kills the child when nothing answers', async () => {
  const { spawnFn, calls } = fakeSpawn(() => {})
  await assert.rejects(startPreview({ port: 4199, spawnFn, probe: async () => false, timeoutMs: 300 }), /did not answer within/)
  assert.deepEqual(calls[0].child.killed, ['SIGTERM'])
})

test('startPreview reports spawn errors', async () => {
  const { spawnFn } = fakeSpawn((c) => c.emit('error', new Error('ENOENT node')))
  await assert.rejects(startPreview({ port: 4199, spawnFn, probe: async () => false, timeoutMs: 2000 }), /ENOENT node/)
})

test('startPreview validates the port', async () => {
  for (const port of [0, -1, 65536, 1.5, Number.NaN]) await assert.rejects(startPreview({ port }), /invalid port/)
})

test('startPreview removes its process exit hook after stop()', async () => {
  const before = process.listenerCount('exit')
  const { spawnFn } = fakeSpawn((c) => c.stdout.emit('data', 'http://localhost:4199/'))
  const server = await startPreview({ port: 4199, spawnFn, probe: async () => true, timeoutMs: 2000 })
  assert.equal(process.listenerCount('exit'), before + 1)
  server.stop()
  assert.equal(process.listenerCount('exit'), before)
})
