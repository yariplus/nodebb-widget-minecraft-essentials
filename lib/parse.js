'use strict'

// Helpers for reading the settings and the server address. They don't load
// anything from NodeBB, so the tests can use them directly.

const defaults = {
  name: 'A Minecraft Server',
  address: '',
  queryport: '',
  navbarStatus: false,
  showIcon: false,
}

const isOn = value => value === true || value === 'on' || value === 'true' || value === 1 || value === '1'

// Turns the saved settings into the shape the plugin uses. Before 2.0, all
// the settings were saved as JSON in one field.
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

// Server icons are 64x64 PNGs, normally a few KB. Anything much bigger is
// dropped, because the icon is sent with every page and status update.
const MAX_ICON_LENGTH = 100000

function cleanIcon (icon) {
  if (typeof icon !== 'string' || icon.length > MAX_ICON_LENGTH * 2) return null
  icon = icon.replace(/\s/g, '')
  if (icon.length > MAX_ICON_LENGTH) return null
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(icon) ? icon : null
}

// The server can send anything as the player count, so only accept a whole
// number and treat anything else as unknown.
function cleanCount (count) {
  if (typeof count === 'string' && /^\d{1,9}$/.test(count.trim())) count = Number(count)
  return Number.isSafeInteger(count) && count >= 0 ? count : '?'
}

module.exports = { defaults, parseSettings, parseAddress, cleanIcon, cleanCount, MAX_ICON_LENGTH }
