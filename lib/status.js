'use strict'

// Keeps the last known status of the configured Minecraft server.
//
// Only the primary NodeBB process queries the server. It shares each result
// with the other processes through pubsub, and pushes changes to open pages.

const dns = require('dns')
const net = require('net')

const { GameDig } = require('gamedig')

const { parseSettings, parseAddress, cleanIcon, cleanCount } = require('./parse')

const meta = require.main.require('./src/meta')
const pubsub = require.main.require('./src/pubsub')
const socketIO = require.main.require('./src/socket.io')
const nconf = require.main.require('nconf')
const winston = require.main.require('winston')

const HASH = 'minecraft-widgets'
const INTERVAL = 60000
const DEFAULT_PORT = 25565
const SRV_PREFIX = '_minecraft._tcp.'

const offline = { isServerOnline: false, onlinePlayers: '?', maxPlayers: '?', icon: null }

let settings = parseSettings({})
let state = { ...offline }
let timer = null
let failed = 0
// Goes up on every start, so a query that was still running when the settings
// changed can't overwrite the status of the new address.
let generation = 0
let listening = false

const isPrimary = () => nconf.get('isPrimary') !== false

// Finds the address and port to query. Without a port, the server's SRV record
// decides, as it does for the Minecraft client.
async function resolveTarget ({ host, port }) {
  let lookupHost = host

  if (!port && !net.isIP(host)) {
    try {
      const records = await dns.promises.resolveSrv(SRV_PREFIX + host)
      if (records.length) {
        records.sort((a, b) => a.priority - b.priority || b.weight - a.weight)
        lookupHost = records[0].name
        port = records[0].port
      }
    } catch (err) {
      // No SRV record, so just use the host.
    }
  }

  const { address } = await dns.promises.lookup(lookupHost)

  return {
    type: 'minecraft',
    host, // Sent in the handshake, as the client does.
    address,
    port: port || DEFAULT_PORT,
    givenPortOnly: true,
  }
}

// What gets sent to pages. The icon is left out unless it's turned on.
function publicState () {
  return {
    isServerOnline: state.isServerOnline,
    onlinePlayers: state.onlinePlayers,
    maxPlayers: state.maxPlayers,
    icon: settings.showIcon ? state.icon : null,
  }
}

async function query () {
  const target = parseAddress(settings.address, settings.queryport)
  if (!target) return { ...offline }

  try {
    const result = await GameDig.query(await resolveTarget(target))
    const ping = (result.raw && result.raw.vanilla && result.raw.vanilla.raw) || {}

    if (failed >= 3) winston.info(`[minecraft-widgets] ${settings.address} is reachable again.`)
    failed = 0

    return {
      isServerOnline: true,
      onlinePlayers: cleanCount(result.numplayers),
      maxPlayers: cleanCount(result.maxplayers),
      icon: cleanIcon(ping.favicon),
    }
  } catch (err) {
    // Log the first three failures, then stay quiet until it's back up.
    if (failed < 3) winston.warn(`[minecraft-widgets] Could not query ${settings.address}: ${err.message}`)
    failed++

    return { ...offline }
  }
}

async function update () {
  const started = generation
  const next = await query()

  // Settings changed while this query was running. Throw the result away,
  // a newer update is already on its way.
  if (started !== generation) return

  const before = JSON.stringify(publicState())
  pubsub.publish('minecraft-widgets:state', next)
  setState(next)

  if (socketIO.server && JSON.stringify(publicState()) !== before) {
    socketIO.server.emit('mw.StatusUpdate', publicState())
  }
}

function setState (next) {
  state = { ...offline, ...next }
}

async function loadSettings () {
  settings = parseSettings(await meta.settings.get(HASH))
}

function listen () {
  if (listening) return
  listening = true

  // Every process reloads the settings when they are saved in any process.
  pubsub.on(`action:settings.set.${HASH}`, () => {
    exports.start().catch(err => winston.error(err.stack))
  })

  // Processes that do not query take the status from the one that does.
  pubsub.on('minecraft-widgets:state', (next) => {
    if (!isPrimary()) setState(next)
  })
}

exports.start = async () => {
  listen()

  if (timer) clearInterval(timer)
  timer = null
  generation++
  failed = 0

  await loadSettings()
  state = { ...offline }

  if (!isPrimary()) return

  timer = setInterval(() => update().catch(err => winston.error(err.stack)), INTERVAL)

  // Do not hold up startup or a settings save for the first query.
  update().catch(err => winston.error(err.stack))
}

exports.get = () => ({ settings, state: publicState() })
