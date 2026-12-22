'use strict'

const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const EventEmitter = require('node:events')

const { startServer, startQueryServer } = require('./helpers/fake-server')

// What the primary process publishes about a server.
const message = (address, status) => ({ server: JSON.stringify([address, '']), status })

// Loads lib/status.js with stand-ins for the NodeBB modules it uses.
function loadStatus (t, { stored, isPrimary = true }) {
  const pubsub = new EventEmitter()
  pubsub.publish = (event, data) => pubsub.emit(event, data)

  const sent = []
  const waiting = []
  const warnings = []
  const settings = {
    get: async () => ({ ...stored }),
    // Like NodeBB before 4.17, this never removes old fields.
    set: async (hash, values) => {
      Object.assign(stored, values)
      pubsub.publish(`action:settings.set.${hash}`, values)
    },
  }
  const modules = {
    './src/meta': { settings },
    './src/pubsub': pubsub,
    './src/socket.io': {
      server: {
        local: {
          emit: (event, status) => {
            sent.push(status)
            if (waiting.length) waiting.shift()(status)
          },
        },
      },
    },
    nconf: { get: () => isPrimary },
    winston: { info () {}, warn: text => warnings.push(text), error: console.error },
  }

  const file = path.join(__dirname, '../lib/status.js')
  const originalRequire = require.main.require
  // Real modules still load; only the NodeBB ones are replaced.
  require.main.require = id => modules[id] || originalRequire.call(require.main, id)
  delete require.cache[file]
  const status = require(file)
  require.main.require = originalRequire

  t.mock.timers.enable({ apis: ['setInterval'] })

  return { status, pubsub, settings, stored, sent, warnings, nextSent: () => new Promise(resolve => waiting.push(resolve)) }
}

test('status: open pages are told when the new address is offline', async (t) => {
  const server = await startServer('normal')
  t.after(server.close)
  const { status, settings, nextSent } = loadStatus(t, { stored: { address: '127.0.0.1', queryport: String(server.port) } })

  let update = nextSent()
  await status.start()
  assert.strictEqual((await update).isServerOnline, true)

  update = nextSent()
  await settings.set('minecraft-widgets', { address: '' })
  assert.strictEqual((await update).isServerOnline, false)
})

test('status: other processes pass changes on to their own pages, once', async (t) => {
  const { status, pubsub, sent } = loadStatus(t, { stored: { address: 'mc.example.com' }, isPrimary: false })
  await status.start()
  assert.strictEqual(sent.length, 0)

  const online = { isServerOnline: true, onlinePlayers: 3, maxPlayers: 20, icon: null }
  pubsub.publish('minecraft-widgets:state', message('mc.example.com', online))
  pubsub.publish('minecraft-widgets:state', message('mc.example.com', online))
  assert.deepStrictEqual(sent, [{ navbarStatus: false, name: 'A Minecraft Server', address: 'mc.example.com', ...online }])
})

test('status: 1.x settings are converted only once', async (t) => {
  const stored = { _: JSON.stringify({ name: 'Old', address: '' }) }
  const { status, stored: saved, nextSent } = loadStatus(t, { stored })

  const update = nextSent()
  await status.start()
  await update
  assert.strictEqual(saved.name, 'Old')

  saved.name = 'New'
  await status.start()
  assert.strictEqual(saved.name, 'New')
  assert.strictEqual(status.get().name, 'New')
})

test('status: saving other settings keeps the status and updates open pages at once', async (t) => {
  const server = await startServer('normal')
  t.after(server.close)
  const stored = { name: 'Old', address: '127.0.0.1', queryport: String(server.port) }
  const { status, settings, sent, nextSent } = loadStatus(t, { stored })

  let update = nextSent()
  await status.start()
  await update

  update = nextSent()
  await settings.set('minecraft-widgets', { name: 'New' })
  const now = await update
  assert.strictEqual(now.name, 'New')
  assert.strictEqual(now.isServerOnline, true)
  assert.strictEqual(now.address, `127.0.0.1:${server.port}`)
  assert.strictEqual(sent.some(entry => !entry.isServerOnline), false)
})

test('status: a new address is not shown with the status of the old one', async (t) => {
  const { status, pubsub, settings, sent } = loadStatus(t, { stored: { address: 'one.example.com' }, isPrimary: false })
  const online = { isServerOnline: true, onlinePlayers: 3, maxPlayers: 20, icon: null }
  await status.start()
  assert.strictEqual(status.getKnown(), null)
  pubsub.publish('minecraft-widgets:state', message('one.example.com', online))
  assert.strictEqual(status.getKnown().onlinePlayers, 3)

  await settings.set('minecraft-widgets', { address: 'two.example.com' })
  await new Promise(resolve => setImmediate(resolve))
  assert.strictEqual(status.get().address, 'two.example.com')
  assert.strictEqual(status.get().isServerOnline, false)
  assert.strictEqual(status.getKnown(), null)

  // The primary process may not have the new settings yet.
  pubsub.publish('minecraft-widgets:state', message('one.example.com', online))
  assert.strictEqual(status.getKnown(), null)

  pubsub.publish('minecraft-widgets:state', message('two.example.com', online))
  assert.deepStrictEqual(sent.map(entry => entry.address), ['one.example.com', 'two.example.com'])
})

test('status: a process that starts late gets the status from the primary one', async (t) => {
  const { status, pubsub, nextSent } = loadStatus(t, { stored: { address: '' } })
  const published = []
  pubsub.on('minecraft-widgets:state', next => published.push(next))

  const update = nextSent()
  await status.start()
  await update
  assert.strictEqual(published.length, 1)

  pubsub.publish('minecraft-widgets:request')
  assert.deepStrictEqual(published[1], published[0])
})

test('status: a late process asks for the status', async (t) => {
  const { status, pubsub } = loadStatus(t, { stored: { address: 'mc.example.com' }, isPrimary: false })
  let asked = 0
  pubsub.on('minecraft-widgets:request', () => { asked++ })
  await status.start()
  assert.strictEqual(asked, 1)
})

test('status: a port that only answers the query protocol is not shown', async (t) => {
  const { status, pubsub } = loadStatus(t, { stored: { address: 'mc.example.com', queryport: '25672' }, isPrimary: false })
  await status.start()
  assert.strictEqual(status.get().address, 'mc.example.com:25672')

  const server = JSON.stringify(['mc.example.com', '25672'])
  const online = { isServerOnline: true, onlinePlayers: 7, maxPlayers: 50, icon: null, queryOnly: true }
  pubsub.publish('minecraft-widgets:state', { server, status: online })
  assert.strictEqual(status.get().address, 'mc.example.com')
})

test('status: the shown address stays the same while the server is down', async (t) => {
  const udp = await startQueryServer()
  const { status, nextSent } = loadStatus(t, { stored: { address: '127.0.0.1', queryport: String(udp.port) } })

  let update = nextSent()
  await status.start()
  const up = await update
  udp.close()
  assert.strictEqual(up.isServerOnline, true)
  assert.strictEqual(up.address, '127.0.0.1')

  update = nextSent()
  t.mock.timers.tick(60000)
  assert.deepStrictEqual(await update, { ...up, isServerOnline: false, onlinePlayers: '?', maxPlayers: '?' })
})

test('status: a query port that did not answer at first is not taken for the game port', async (t) => {
  const closed = await startQueryServer()
  closed.close()
  const { status, nextSent } = loadStatus(t, { stored: { address: '127.0.0.1', queryport: String(closed.port) } })

  let update = nextSent()
  await status.start()
  assert.strictEqual((await update).isServerOnline, false)

  const udp = await startQueryServer(closed.port)
  t.after(udp.close)
  update = nextSent()
  t.mock.timers.tick(60000)
  const up = await update
  assert.strictEqual(up.isServerOnline, true)
  assert.strictEqual(up.address, '127.0.0.1')
})

test('status: a port that players could join through stays in the address', async (t) => {
  const server = await startServer('normal')
  const udp = await startQueryServer(server.port)
  t.after(udp.close)
  const { status, settings, nextSent } = loadStatus(t, { stored: { address: '127.0.0.1', queryport: String(server.port) } })

  let update = nextSent()
  await status.start()
  const up = await update
  // Like a server that is shutting down.
  server.close()
  assert.strictEqual(up.address, `127.0.0.1:${server.port}`)
  assert.strictEqual(up.onlinePlayers, 3)

  update = nextSent()
  t.mock.timers.tick(60000)
  const stopping = await update
  assert.strictEqual(stopping.onlinePlayers, 7)
  assert.strictEqual(stopping.address, up.address)

  // That says nothing about another port.
  const other = await startQueryServer()
  t.after(other.close)
  update = nextSent()
  await settings.set('minecraft-widgets', { address: '127.0.0.1', queryport: String(other.port) })
  assert.strictEqual((await update).address, '127.0.0.1')
})

test('status: a failure at the old address is not blamed on the new one', async (t) => {
  const server = await startServer('normal')
  t.after(server.close)
  const closed = await startServer('normal')
  closed.close()
  const { status, settings, warnings, nextSent } = loadStatus(t, { stored: { address: '127.0.0.1', queryport: String(closed.port) } })

  await status.start()
  const update = nextSent()
  await settings.set('minecraft-widgets', { address: 'localhost', queryport: String(server.port) })
  assert.strictEqual((await update).isServerOnline, true)
  // Long enough for the first query to give up.
  await new Promise(resolve => setTimeout(resolve, 3500))
  assert.deepStrictEqual(warnings, [])
})
