'use strict'

const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const { fork } = require('node:child_process')
const { monitorEventLoopDelay } = require('node:perf_hooks')

const { query, MEMORY_MB } = require('../lib/query')
const { startServer } = require('./helpers/fake-server')
const { makePng, dataUri } = require('./helpers/png')

// Starts a fake server in its own process, so its work doesn't show up in
// this process's event loop.
function forkServer (t, mode) {
  const child = fork(path.join(__dirname, 'helpers/fake-server.js'), {
    env: { ...process.env, MW_FAKE_SERVER: mode },
  })
  t.after(() => child.kill())
  return new Promise((resolve, reject) => {
    child.once('message', resolve)
    child.once('error', reject)
  })
}

test('query: reads the player counts and the icon', async (t) => {
  const server = await startServer('normal')
  t.after(server.close)

  const status = await query({ host: '127.0.0.1', port: server.port })
  assert.deepStrictEqual(status, { onlinePlayers: 3, maxPlayers: 20, icon: dataUri(makePng(64, 64)) })
})

test('query: a server that floods the connection fails without stalling this process', async (t) => {
  const port = await forkServer(t, 'flood')

  const delay = monitorEventLoopDelay({ resolution: 10 })
  delay.enable()
  await assert.rejects(query({ host: '127.0.0.1', port }))
  delay.disable()

  // Run in this process, the same query stalls it for several hundred ms.
  assert.ok(delay.max / 1e6 < 200, `the event loop stalled for ${Math.round(delay.max / 1e6)}ms`)
})

test('query: the memory limit holds even with a larger one in NODE_OPTIONS', async (t) => {
  const before = process.env.NODE_OPTIONS
  process.env.NODE_OPTIONS = '--max-old-space-size=4096'
  t.after(() => {
    if (before === undefined) delete process.env.NODE_OPTIONS
    else process.env.NODE_OPTIONS = before
  })

  const started = Date.now()
  await assert.rejects(
    query({ host: '127.0.0.1', port: 1 }, { script: path.join(__dirname, 'helpers/memory-hog.js'), timeout: 15000 }),
    /stopped early/
  )
  assert.ok(Date.now() - started < 15000, `not stopped at ${MEMORY_MB} MB`)
})

test('query: gives up when the query takes too long', async (t) => {
  const server = await startServer('silent')
  t.after(server.close)

  const started = Date.now()
  await assert.rejects(query({ host: '127.0.0.1', port: server.port }, { timeout: 300 }), /timed out/)
  assert.ok(Date.now() - started < 1500)
})
