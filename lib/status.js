'use strict'

// Keeps the last known status of the configured Minecraft server.

const { GameDig } = require('gamedig')

const meta = require.main.require('./src/meta')
const socketIO = require.main.require('./src/socket.io')
const winston = require.main.require('winston')

const INTERVAL = 60000
const DEFAULT_PORT = 25565

const defaults = {
  name: 'A Minecraft Server',
  address: '',
  queryport: '',
  navbarStatus: false,
  showIcon: false,
}

const offline = { isServerOnline: false, onlinePlayers: '?', maxPlayers: '?', icon: null, version: null }

let settings = { ...defaults }
let state = { ...offline }
let timer = null
let failed = 0

const isOn = value => value === true || value === 'on' || value === 'true' || value === 1 || value === '1'

async function loadSettings () {
  let stored = await meta.settings.get('minecraft-widgets')

  // Versions before 2.0 kept every setting as JSON in a single field.
  if (stored && stored._ && stored.address === undefined) {
    try {
      stored = JSON.parse(stored._)
    } catch (err) {
      stored = {}
    }
  }

  stored = stored || {}

  settings = {
    name: String(stored.name || defaults.name),
    address: String(stored.address || '').trim(),
    queryport: String(stored.queryport || '').trim(),
    navbarStatus: isOn(stored.navbarStatus),
    showIcon: isOn(stored.showIcon),
  }
}

// Splits "host" or "host:port". The port setting wins over a port in the address.
function target () {
  let host = settings.address
  let port = parseInt(settings.queryport, 10)

  const match = host.match(/^(.+):(\d+)$/)
  if (match) {
    host = match[1]
    if (!port) port = parseInt(match[2], 10)
  }

  if (!host || host === '0.0.0.0') return null

  const options = { type: 'minecraft', host }

  // Without a port GameDig looks up the server's SRV record, so only pass a
  // port that is not the default.
  if (port && port !== DEFAULT_PORT && port > 0 && port < 65536) options.port = port

  return options
}

function cleanIcon (icon) {
  if (typeof icon !== 'string') return null
  icon = icon.replace(/\s/g, '')
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(icon) ? icon : null
}

async function update () {
  const options = target()

  if (!options) {
    state = { ...offline }
    return
  }

  try {
    const result = await GameDig.query(options)
    const ping = (result.raw && result.raw.vanilla && result.raw.vanilla.raw) || {}

    state = {
      isServerOnline: true,
      onlinePlayers: result.numplayers,
      maxPlayers: result.maxplayers,
      icon: cleanIcon(ping.favicon),
      version: result.version || null,
    }

    if (failed >= 3) winston.info(`[minecraft-widgets] ${settings.address} is reachable again.`)
    failed = 0
  } catch (err) {
    state = { ...offline }

    // Log the first three failures in a row, then stay quiet until it works again.
    if (failed < 3) winston.warn(`[minecraft-widgets] Could not query ${settings.address}: ${err.message}`)
    failed++
  }

  if (socketIO.server) {
    socketIO.server.emit('mw.StatusUpdate', {
      isServerOnline: state.isServerOnline,
      onlinePlayers: state.onlinePlayers,
      maxPlayers: state.maxPlayers,
    })
  }
}

exports.start = async () => {
  if (timer) clearInterval(timer)

  await loadSettings()
  failed = 0

  timer = setInterval(() => update().catch(err => winston.error(err.stack)), INTERVAL)

  // Do not hold up startup or a settings save for the first query.
  update().catch(err => winston.error(err.stack))
}

exports.get = () => ({ settings, state })
