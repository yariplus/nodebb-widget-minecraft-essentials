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

const DEFAULT_PORT = 25565

const isOn = value => value === true || value === 'on' || value === 'true' || value === 1 || value === '1'

// Before 2.0, all the settings were saved as JSON in one field.
const isOldFormat = stored => Boolean(stored && stored._ && stored.address === undefined)

// Turns the saved settings into the shape the plugin uses.
function parseSettings (stored) {
  if (isOldFormat(stored)) {
    try {
      stored = JSON.parse(stored._)
    } catch (err) {
      stored = {}
    }
    // The old version always saved a port, 25565 by default. Now that would
    // replace a port in the address.
    if (stored && Number(stored.queryport) === DEFAULT_PORT && (parseAddress(stored.address) || {}).port) {
      stored.queryport = ''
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

// The opposite: settings as the settings page saves them.
function toStored (settings) {
  return {
    name: settings.name,
    address: settings.address,
    queryport: settings.queryport,
    navbarStatus: settings.navbarStatus ? 'on' : 'off',
    showIcon: settings.showIcon ? 'on' : 'off',
  }
}

const validPort = port => Number.isInteger(port) && port > 0 && port < 65536

// The port setting as a number, or null when it is empty or not a port.
function parsePort (queryport) {
  const text = String(queryport || '').trim()
  const port = /^\d+$/.test(text) ? Number(text) : null
  return validPort(port) ? port : null
}

// Splits "host", "host:port", "ipv6", "[ipv6]" or "[ipv6]:port". The port
// setting wins over a port in the address. The default port counts as no port,
// as it does for the Minecraft client, so the server's SRV record still
// applies. Returns null without a usable host.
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

  port = parsePort(queryport) || port
  if (!validPort(port) || port === DEFAULT_PORT) port = null

  if (!host || host === '0.0.0.0' || /[\s/]/.test(host)) return null

  return { host, port }
}

// The address to show and copy. Players need the port from the port setting
// too, or they would end up at a different server.
function displayAddress (address, queryport) {
  const target = parseAddress(address, queryport)
  if (!target || !parsePort(queryport)) return String(address || '').trim()
  if (!target.port) return target.host
  return (target.host.includes(':') ? `[${target.host}]` : target.host) + ':' + target.port
}

// Server icons are 64x64 PNGs, normally a few KB. Anything much bigger is
// dropped, because the icon is sent with every page and status update.
const MAX_ICON_LENGTH = 100000
const ICON_SIZE = 64

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
// The parts of a PNG needed to draw it. Text, color profiles and anything
// else are left out.
const KEEP_CHUNKS = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND'])

// Returns the PNG with only the chunks above, or null unless it is a still
// 64x64 image, the only size the Minecraft client shows. A small PNG can
// claim to be thousands of pixels wide, and every visitor's browser would
// unpack it to full size.
function cleanPng (png) {
  if (png.length < 8 || !png.subarray(0, 8).equals(PNG_SIGNATURE)) return null

  const kept = [PNG_SIGNATURE]
  let pos = 8
  let hasData = false

  while (pos + 12 <= png.length) {
    const length = png.readUInt32BE(pos)
    const type = png.toString('latin1', pos + 4, pos + 8)
    const end = pos + 12 + length
    if (end > png.length) return null

    if (pos === 8) {
      if (type !== 'IHDR' || length !== 13) return null
      if (png.readUInt32BE(pos + 8) !== ICON_SIZE || png.readUInt32BE(pos + 12) !== ICON_SIZE) return null
    }

    // Animated PNG.
    if (type === 'acTL') return null
    if (type === 'IDAT') hasData = true
    if (KEEP_CHUNKS.has(type)) kept.push(png.subarray(pos, end))

    // Anything after the end of the image is dropped.
    if (type === 'IEND') return hasData ? Buffer.concat(kept) : null

    pos = end
  }

  return null
}

function cleanIcon (icon) {
  if (typeof icon !== 'string' || icon.length > MAX_ICON_LENGTH * 2) return null
  icon = icon.replace(/\s/g, '')
  if (icon.length > MAX_ICON_LENGTH) return null

  const match = icon.match(/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/)
  if (!match) return null

  const png = cleanPng(Buffer.from(match[1], 'base64'))
  return png ? 'data:image/png;base64,' + png.toString('base64') : null
}

// The server can send anything as the player count, so only accept a whole
// number and treat anything else as unknown.
function cleanCount (count) {
  if (typeof count === 'string' && /^\d{1,9}$/.test(count.trim())) count = Number(count)
  return Number.isSafeInteger(count) && count >= 0 ? count : '?'
}

module.exports = { DEFAULT_PORT, defaults, isOldFormat, parseSettings, toStored, parseAddress, displayAddress, cleanIcon, cleanCount, MAX_ICON_LENGTH }
