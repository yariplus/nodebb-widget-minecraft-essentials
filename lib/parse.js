'use strict'

// Pure helpers for reading the settings and the server address. Kept apart
// from NodeBB so they can be tested on their own.

const defaults = {
  name: 'A Minecraft Server',
  address: '',
  queryport: '',
  navbarStatus: false,
  showIcon: false,
}

const isOn = value => value === true || value === 'on' || value === 'true' || value === 1 || value === '1'

// Converts the settings as stored to the settings used here. Versions before
// 2.0 kept every setting as JSON in a single field.
function parseSettings (stored) {
  if (stored && stored._ && stored.address === undefined) {
    try {
      stored = JSON.parse(stored._)
    } catch (err) {
      stored = {}
    }
  }

  stored = stored || {}

  return {
    name: String(stored.name || defaults.name),
    address: String(stored.address || '').trim(),
    queryport: String(stored.queryport || '').trim(),
    navbarStatus: isOn(stored.navbarStatus),
    showIcon: isOn(stored.showIcon),
  }
}

const validPort = port => Number.isInteger(port) && port > 0 && port < 65536

// Splits "host", "host:port", "ipv6", "[ipv6]" or "[ipv6]:port". The port
// setting wins over a port in the address. Returns null without a usable host.
function parseAddress (address, queryport) {
  address = String(address || '').trim()

  let host = address
  let port = null

  const bracketed = address.match(/^\[([^\]]+)\](?::(\d+))?$/)
  if (bracketed) {
    host = bracketed[1]
    if (bracketed[2]) port = parseInt(bracketed[2], 10)
  } else if ((address.match(/:/g) || []).length === 1) {
    // More than one colon is a bare IPv6 address, which cannot carry a port.
    const match = address.match(/^(.+):(\d+)$/)
    if (match) {
      host = match[1]
      port = parseInt(match[2], 10)
    }
  }

  const setPort = parseInt(queryport, 10)
  if (validPort(setPort)) port = setPort
  if (!validPort(port)) port = null

  if (!host || host === '0.0.0.0' || /[\s/]/.test(host)) return null

  return { host, port }
}

// The server icon is a 64x64 PNG, a few KB at most. Anything much larger is
// refused, since it goes into every page and every status update.
const MAX_ICON_LENGTH = 100000

function cleanIcon (icon) {
  if (typeof icon !== 'string' || icon.length > MAX_ICON_LENGTH * 2) return null
  icon = icon.replace(/\s/g, '')
  if (icon.length > MAX_ICON_LENGTH) return null
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(icon) ? icon : null
}

// Player counts come from the queried server, which can send any JSON value.
// Only a whole number is shown; anything else shows as unknown.
function cleanCount (count) {
  if (typeof count === 'string' && /^\d{1,9}$/.test(count.trim())) count = Number(count)
  return Number.isSafeInteger(count) && count >= 0 ? count : '?'
}

module.exports = { defaults, parseSettings, parseAddress, cleanIcon, cleanCount, MAX_ICON_LENGTH }
