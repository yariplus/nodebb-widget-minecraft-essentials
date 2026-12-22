'use strict'

const test = require('node:test')
const assert = require('node:assert')

const { parseAddress, displayAddress, isOldFormat, parseSettings, toStored, cleanIcon, cleanCount, MAX_ICON_LENGTH } = require('../lib/parse')
const { makePng, dataUri } = require('./helpers/png')

test('parseAddress: host only', () => {
  assert.deepStrictEqual(parseAddress('play.example.com', ''), { host: 'play.example.com', port: null })
})

test('parseAddress: host:port', () => {
  assert.deepStrictEqual(parseAddress('play.example.com:25566', ''), { host: 'play.example.com', port: 25566 })
})

test('parseAddress: the port setting wins', () => {
  assert.deepStrictEqual(parseAddress('play.example.com:25566', '25570'), { host: 'play.example.com', port: 25570 })
})

test('parseAddress: the default port counts as no port', () => {
  assert.deepStrictEqual(parseAddress('play.example.com', '25565'), { host: 'play.example.com', port: null })
  assert.deepStrictEqual(parseAddress('play.example.com:25565', ''), { host: 'play.example.com', port: null })
  assert.deepStrictEqual(parseAddress('play.example.com:25566', '25565'), { host: 'play.example.com', port: null })
})

test('parseAddress: invalid ports are ignored', () => {
  assert.deepStrictEqual(parseAddress('play.example.com:99999', '0'), { host: 'play.example.com', port: null })
})

test('parseAddress: bare IPv6', () => {
  assert.deepStrictEqual(parseAddress('2001:db8::1', ''), { host: '2001:db8::1', port: null })
})

test('parseAddress: bracketed IPv6 with and without port', () => {
  assert.deepStrictEqual(parseAddress('[2001:db8::1]:25566', ''), { host: '2001:db8::1', port: 25566 })
  assert.deepStrictEqual(parseAddress('[::1]', ''), { host: '::1', port: null })
})

test('parseAddress: nothing to query', () => {
  assert.strictEqual(parseAddress('', ''), null)
  assert.strictEqual(parseAddress('0.0.0.0', ''), null)
  assert.strictEqual(parseAddress('not a host', ''), null)
})

test('parseAddress: a port setting that is not a whole number is ignored', () => {
  for (const port of ['1e4', '25566.5', '25566x', '-5']) {
    assert.deepStrictEqual(parseAddress('play.example.com', port), { host: 'play.example.com', port: null })
  }
})

test('displayAddress: includes the port players need', () => {
  assert.strictEqual(displayAddress('play.example.com', '25566'), 'play.example.com:25566')
  assert.strictEqual(displayAddress('play.example.com:25566', '25570'), 'play.example.com:25570')
  assert.strictEqual(displayAddress('2001:db8::1', '25566'), '[2001:db8::1]:25566')
  assert.strictEqual(displayAddress('[2001:db8::1]', '25566'), '[2001:db8::1]:25566')
})

test('displayAddress: leaves the address alone without a port to add', () => {
  assert.strictEqual(displayAddress('play.example.com', ''), 'play.example.com')
  assert.strictEqual(displayAddress('play.example.com', '25565'), 'play.example.com')
  assert.strictEqual(displayAddress('play.example.com:25566', ''), 'play.example.com:25566')
  assert.strictEqual(displayAddress('play.example.com:25566', '25565'), 'play.example.com')
  assert.strictEqual(displayAddress('play.example.com', '99999'), 'play.example.com')
  assert.strictEqual(displayAddress('', '25566'), '')
  assert.strictEqual(displayAddress('not a host', '25566'), 'not a host')
})

test('parseSettings: defaults', () => {
  assert.deepStrictEqual(parseSettings(null), {
    name: 'A Minecraft Server', address: '', queryport: '', navbarStatus: false, showIcon: false,
  })
})

test('parseSettings: values saved by the settings page', () => {
  assert.deepStrictEqual(parseSettings({ name: 'Mine', address: ' mc.example.com ', queryport: '25566', navbarStatus: 'on', showIcon: 'off' }), {
    name: 'Mine', address: 'mc.example.com', queryport: '25566', navbarStatus: true, showIcon: false,
  })
})

test('parseSettings: 1.x settings stored as JSON', () => {
  const stored = { _: JSON.stringify({ address: 'mc.example.com', queryport: '25565', name: 'Old', navbarStatus: 1, showIcon: 0 }) }
  assert.deepStrictEqual(parseSettings(stored), {
    name: 'Old', address: 'mc.example.com', queryport: '25565', navbarStatus: true, showIcon: false,
  })
})

test('parseSettings: the default port of 1.x does not replace a port in the address', () => {
  const port = (address, queryport) => parseSettings({ _: JSON.stringify({ address, queryport }) }).queryport
  assert.strictEqual(port('mc.example.com:25570', '25565'), '')
  assert.strictEqual(port('mc.example.com:25570', '25571'), '25571')
  assert.strictEqual(port('mc.example.com', '25565'), '25565')
})

test('toStored: 1.x settings convert to what the settings page saves', () => {
  const old = { _: JSON.stringify({ address: 'mc.example.com', queryport: '25566', name: 'Old', navbarStatus: true, showIcon: false }) }
  assert.strictEqual(isOldFormat(old), true)

  const stored = toStored(parseSettings(old))
  assert.deepStrictEqual(stored, {
    name: 'Old', address: 'mc.example.com', queryport: '25566', navbarStatus: 'on', showIcon: 'off',
  })
  assert.strictEqual(isOldFormat({ ...old, ...stored }), false)
  assert.deepStrictEqual(parseSettings({ ...old, ...stored }), parseSettings(old))
})

test('parseSettings: broken 1.x JSON falls back to defaults', () => {
  assert.strictEqual(parseSettings({ _: '{oops' }).address, '')
})

test('cleanIcon: keeps a 64x64 PNG', () => {
  const icon = dataUri(makePng(64, 64))
  assert.strictEqual(cleanIcon(icon), icon)
  assert.strictEqual(cleanIcon(icon.slice(0, 40) + '\n' + icon.slice(40)), icon)
})

test('cleanIcon: refuses anything that is not a PNG', () => {
  assert.strictEqual(cleanIcon('data:image/svg+xml;base64,PHN2Zz4='), null)
  assert.strictEqual(cleanIcon('data:image/png;base64,PHN2Zz4='), null)
  assert.strictEqual(cleanIcon('javascript:alert(1)'), null)
  assert.strictEqual(cleanIcon(undefined), null)
  assert.strictEqual(cleanIcon({}), null)
})

test('cleanIcon: refuses other sizes', () => {
  assert.strictEqual(cleanIcon(dataUri(makePng(65, 64))), null)
  assert.strictEqual(cleanIcon(dataUri(makePng(32, 32))), null)
  // Small to send, but thousands of pixels wide.
  assert.strictEqual(cleanIcon(dataUri(makePng(4000, 4000))), null)
})

test('cleanIcon: refuses animated and broken PNGs', () => {
  assert.strictEqual(cleanIcon(dataUri(makePng(64, 64, { before: [['acTL', Buffer.alloc(8)]] }))), null)

  const png = makePng(64, 64)
  assert.strictEqual(cleanIcon(dataUri(png.subarray(0, png.length - 12))), null)

  const iend = png.subarray(png.length - 12)
  const noData = Buffer.concat([png.subarray(0, 33), iend])
  assert.strictEqual(cleanIcon(dataUri(noData)), null)
})

test('cleanIcon: drops text, color profiles and anything after the image', () => {
  const plain = dataUri(makePng(64, 64))
  const extra = makePng(64, 64, {
    before: [['tEXt', Buffer.from('Comment\0hello')], ['iCCP', Buffer.alloc(200)]],
    after: [['zTXt', Buffer.alloc(50)]],
    trailing: Buffer.from('<html>'),
  })
  assert.strictEqual(cleanIcon(dataUri(extra)), plain)
  assert.strictEqual(cleanIcon(cleanIcon(dataUri(extra))), plain)
})

test('cleanCount: keeps whole numbers', () => {
  assert.strictEqual(cleanCount(0), 0)
  assert.strictEqual(cleanCount(42), 42)
  assert.strictEqual(cleanCount('17'), 17)
})

test('cleanCount: anything else is unknown', () => {
  for (const value of [undefined, null, -1, 1.5, NaN, Infinity, '', 'abc', '[[a:b]]', '<b>1</b>', {}, [], true]) {
    assert.strictEqual(cleanCount(value), '?')
  }
})

test('cleanIcon: refuses oversized icons', () => {
  const bloated = dataUri(makePng(64, 64, { before: [['tEXt', Buffer.alloc(MAX_ICON_LENGTH)]] }))
  assert.strictEqual(cleanIcon(bloated), null)
  assert.strictEqual(cleanIcon('data:image/png;base64,' + 'A'.repeat(MAX_ICON_LENGTH)), null)
})
