'use strict'

const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const EventEmitter = require('node:events')

const { startServer } = require('./helpers/fake-server')

// Loads lib/status.js with stand-ins for the NodeBB modules it uses.
function loadStatus (t, { stored, isPrimary = true }) {
  const pubsub = new EventEmitter()
  pubsub.publish = (event, data) => pubsub.emit(event, data)

  const sent = []
  const waiting = []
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
    winston: { info () {}, warn () {}, error: console.error },
  }

  const file = path.join(__dirname, '../lib/status.js')
  const originalRequire = require.main.require
  // Real modules still load; only the NodeBB ones are replaced.
  require.main.require = id => modules[id] || originalRequire.call(require.main, id)
  delete require.cache[file]
  const status = require(file)
  require.main.require = originalRequire

  t.mock.timers.enable({ apis: ['setInterval'] })

  return { status, pubsub, settings, stored, sent, nextSent: () => new Promise(resolve => waiting.push(resolve)) }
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
  pubsub.publish('minecraft-widgets:state', online)
  pubsub.publish('minecraft-widgets:state', online)
  assert.deepStrictEqual(sent, [online])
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
  assert.strictEqual(status.get().settings.name, 'New')
})
