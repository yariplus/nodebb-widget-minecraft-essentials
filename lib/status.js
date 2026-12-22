'use strict'

// Keeps the last known status of the configured Minecraft server.
//
// Only the primary NodeBB process on each host queries the server. It shares
// each result with the other processes through pubsub. Every process pushes
// changes to the pages connected to it.

const { isOldFormat, parseSettings, toStored, parseAddress, displayAddress } = require('./parse')
const { query: queryServer } = require('./query')

const meta = require.main.require('./src/meta')
const pubsub = require.main.require('./src/pubsub')
const socketIO = require.main.require('./src/socket.io')
const nconf = require.main.require('nconf')
const winston = require.main.require('winston')

const HASH = 'minecraft-widgets'
const INTERVAL = 60000

const offline = { isServerOnline: false, onlinePlayers: '?', maxPlayers: '?', icon: null, queryOnly: false }

let settings = parseSettings({})
let state = { ...offline }
let joinable = false
// False until the server set in the settings has been queried once.
let known = false
// The status that open pages were last sent, as JSON. Empty after a start, so
// the first result is always sent.
let sent = ''
let timer = null
let failed = 0
// Goes up when the settings change, so a query that was still running can't
// overwrite the status of the new address.
let generation = 0
let listening = false

const isPrimary = () => nconf.get('isPrimary') !== false

// Error messages can contain names from DNS, so keep them to one short line.
const logText = text => String(text).replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 200)

// What pages show. The icon is left out unless it's turned on.
function forPages () {
  return {
    navbarStatus: settings.navbarStatus,
    name: settings.name,
    address: displayAddress(settings.address, state.queryOnly ? '' : settings.queryport),
    isServerOnline: state.isServerOnline,
    onlinePlayers: state.onlinePlayers,
    maxPlayers: state.maxPlayers,
    icon: settings.showIcon ? state.icon : null,
  }
}

async function update () {
  const started = generation
  const target = parseAddress(settings.address, settings.queryport)
  // Keep queryOnly, or the shown address would change while the server is down.
  let next = { ...offline, queryOnly: state.queryOnly }
  let error = null

  if (target) {
    try {
      next = { isServerOnline: true, ...await queryServer(target) }
    } catch (err) {
      error = err
    }
  }

  // Settings changed while this query was running. Throw the result away,
  // a newer update is already on its way.
  if (started !== generation) return

  // Once players could join through the port, it isn't a separate query port. A
  // server that shuts down closes its game port first, and can still answer the
  // query protocol while it saves its worlds.
  if (next.isServerOnline && !next.queryOnly) joinable = true
  if (joinable) next.queryOnly = false

  if (target) logResult(error)
  setState(next)
  publish()
}

function logResult (error) {
  if (error) {
    // Log the first three failures, then stay quiet until it's back up.
    if (failed < 3) winston.warn(`[minecraft-widgets] Could not query ${logText(settings.address)}: ${logText(error.message)}`)
    failed++
    return
  }

  if (failed >= 3) winston.info(`[minecraft-widgets] ${logText(settings.address)} is reachable again.`)
  failed = 0
}

// Tells the processes which server a status belongs to: while the settings
// change, some of them still have the old ones.
const serverKey = () => JSON.stringify([settings.address, settings.queryport])

const publish = () => pubsub.publish('minecraft-widgets:state', { server: serverKey(), status: state })

function setState (next) {
  state = { ...offline, ...next }
  known = true
  updatePages()
}

function updatePages () {
  const status = JSON.stringify(forPages())
  if (status === sent || !socketIO.server) return
  sent = status
  socketIO.server.local.emit('mw.StatusUpdate', forPages())
}

async function loadSettings () {
  const stored = await meta.settings.get(HASH)
  const loaded = parseSettings(stored)

  // The settings page can't read the old format: it would show empty fields,
  // and saving them would lose the settings.
  if (isPrimary() && isOldFormat(stored)) await meta.settings.set(HASH, toStored(loaded), true)

  return loaded
}

function listen () {
  if (listening) return
  listening = true

  // Every process reloads the settings when they are saved in any process.
  pubsub.on(`action:settings.set.${HASH}`, () => {
    exports.start().catch(err => winston.error(err.stack))
  })

  // Processes that do not query take the status from the one that does.
  pubsub.on('minecraft-widgets:state', ({ server, status }) => {
    if (!isPrimary() && server === serverKey()) setState(status)
  })
  pubsub.on('minecraft-widgets:request', () => {
    if (isPrimary() && known) publish()
  })
}

exports.start = async () => {
  listen()

  const started = ++generation
  const loaded = await loadSettings()

  // Started again in the meantime. Going on would leave two timers running.
  if (started !== generation) return

  // Queries started while the settings were loading still used the old ones.
  generation++

  const sameServer = loaded.address === settings.address && loaded.queryport === settings.queryport
  settings = loaded
  failed = 0

  if (sameServer && known) {
    // Keep the status, only the name or the display settings can have changed.
    updatePages()
  } else {
    state = { ...offline }
    joinable = false
    known = false
    sent = ''
  }

  if (!isPrimary()) {
    // The status may have been published before this process was ready for it.
    pubsub.publish('minecraft-widgets:request')
    return
  }

  if (timer) clearInterval(timer)
  timer = setInterval(() => update().catch(err => winston.error(err.stack)), INTERVAL)

  // Do not hold up startup or a settings save for the first query.
  update().catch(err => winston.error(err.stack))
}

exports.get = forPages

// Null until there is a status, so that pages keep what they show when NodeBB
// has just restarted. They are sent the status once it's there.
exports.getKnown = () => (known ? forPages() : null)
