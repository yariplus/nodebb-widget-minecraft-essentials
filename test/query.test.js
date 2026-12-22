'use strict'

const test = require('node:test')
const assert = require('node:assert')
const net = require('node:net')
const path = require('node:path')
const { fork } = require('node:child_process')
const { monitorEventLoopDelay } = require('node:perf_hooks')

const { query, MEMORY_MB } = require('../lib/query')
const { startServer, startQueryServer } = require('./helpers/fake-server')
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

// The query process gets these from this one.
function setNodeOptions (t, options) {
  const before = process.env.NODE_OPTIONS
  process.env.NODE_OPTIONS = options
  t.after(() => {
    if (before === undefined) delete process.env.NODE_OPTIONS
    else process.env.NODE_OPTIONS = before
  })
}

test('query: reads the player counts and the icon', async (t) => {
  const server = await startServer('normal')
  t.after(server.close)

  const status = await query({ host: '127.0.0.1', port: server.port })
  assert.deepStrictEqual(status, { onlinePlayers: 3, maxPlayers: 20, icon: dataUri(makePng(64, 64)), queryOnly: false })
})

test('query: a server that hides its player counts is online', async (t) => {
  const server = await startServer('hidden')
  t.after(server.close)

  const status = await query({ host: '127.0.0.1', port: server.port })
  assert.deepStrictEqual(status, { onlinePlayers: '?', maxPlayers: '?', icon: dataUri(makePng(64, 64)), queryOnly: false })
})

test('query: the status ping wins over the query protocol, also when it hides the counts', async (t) => {
  for (const [mode, onlinePlayers] of [['normal', 3], ['hidden', '?']]) {
    const server = await startServer(mode)
    t.after(server.close)
    const udp = await startQueryServer(server.port)
    t.after(udp.close)

    const status = await query({ host: '127.0.0.1', port: server.port })
    assert.strictEqual(status.onlinePlayers, onlinePlayers)
    assert.strictEqual(status.queryOnly, false)
  }
})

test('query: a server that only answers the query protocol', async (t) => {
  const udp = await startQueryServer()
  t.after(udp.close)

  const status = await query({ host: '127.0.0.1', port: udp.port })
  assert.deepStrictEqual(status, { onlinePlayers: 7, maxPlayers: 50, icon: null, queryOnly: true })
})

test('query: a connection to itself does not count as a port that accepts connections', async (t) => {
  setNodeOptions(t, `--require ${path.join(__dirname, 'helpers/self-connect.js')}`)
  const udp = await startQueryServer()
  t.after(udp.close)

  const status = await query({ host: '127.0.0.1', port: udp.port })
  assert.strictEqual(status.queryOnly, true)
})

test('query: a server that ignores the status ping, but accepts connections', async (t) => {
  const server = await startServer('closed')
  t.after(server.close)
  const udp = await startQueryServer(server.port)
  t.after(udp.close)

  const status = await query({ host: '127.0.0.1', port: server.port })
  assert.deepStrictEqual(status, { onlinePlayers: 7, maxPlayers: 50, icon: null, queryOnly: false })
})

test('query: one lost reply does not make the server offline', async (t) => {
  const server = await startServer('flaky')
  t.after(server.close)

  const status = await query({ host: '127.0.0.1', port: server.port })
  assert.strictEqual(status.onlinePlayers, 3)
})

test('query: one lost reply does not switch to the counts from the query protocol', async (t) => {
  const server = await startServer('flaky')
  t.after(server.close)
  const udp = await startQueryServer(server.port)
  t.after(udp.close)

  const status = await query({ host: '127.0.0.1', port: server.port })
  assert.strictEqual(status.onlinePlayers, 3)
})

test('query: a server that sends the end of its status separately', async (t) => {
  const server = await startServer('split')
  t.after(server.close)

  const status = await query({ host: '127.0.0.1', port: server.port })
  assert.strictEqual(status.onlinePlayers, 3)
})

test('query: a reply longer than the protocol allows is not read to the end', async (t) => {
  const durations = []
  const server = net.createServer((socket) => {
    const started = Date.now()
    socket.on('error', () => {})
    socket.on('close', () => durations.push(Date.now() - started))
    // The start of a packet of 2 GB.
    socket.once('data', () => socket.write(Buffer.from('ffffffff0700ffffffff07', 'hex')))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())

  await assert.rejects(query({ host: '127.0.0.1', port: server.address().port }), /No answer/)
  assert.ok(durations.length && Math.max(...durations) < 1000, `connected for ${durations}ms`)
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
  setNodeOptions(t, '--max-old-space-size=4096')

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
