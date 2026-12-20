'use strict'

const test = require('node:test')
const assert = require('node:assert')

const { parseAddress, parseSettings, cleanIcon, cleanCount, MAX_ICON_LENGTH } = require('../lib/parse')

test('parseAddress: host only', () => {
  assert.deepStrictEqual(parseAddress('play.example.com', ''), { host: 'play.example.com', port: null })
})

test('parseAddress: host:port', () => {
  assert.deepStrictEqual(parseAddress('play.example.com:25566', ''), { host: 'play.example.com', port: 25566 })
})

test('parseAddress: the port setting wins', () => {
  assert.deepStrictEqual(parseAddress('play.example.com:25566', '25570'), { host: 'play.example.com', port: 25570 })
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

test('parseSettings: broken 1.x JSON falls back to defaults', () => {
  assert.strictEqual(parseSettings({ _: '{oops' }).address, '')
})

test('cleanIcon', () => {
  assert.strictEqual(cleanIcon('data:image/png;base64,iVBO\nRw0K'), 'data:image/png;base64,iVBORw0K')
  assert.strictEqual(cleanIcon('data:image/svg+xml;base64,PHN2Zz4='), null)
  assert.strictEqual(cleanIcon('javascript:alert(1)'), null)
  assert.strictEqual(cleanIcon(undefined), null)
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
  const prefix = 'data:image/png;base64,'
  assert.strictEqual(cleanIcon(prefix + 'A'.repeat(1000)), prefix + 'A'.repeat(1000))
  assert.strictEqual(cleanIcon(prefix + 'A'.repeat(MAX_ICON_LENGTH)), null)
})
