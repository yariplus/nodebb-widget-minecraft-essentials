'use strict'

const test = require('node:test')
const assert = require('node:assert')
const dgram = require('node:dgram')
const path = require('node:path')

const { query } = require('../lib/query')
const { startServer } = require('./helpers/fake-server')

// The query process gets this from this one.
process.env.NODE_OPTIONS = `--require ${path.join(__dirname, 'helpers/dns.js')}`

test('dns: finds a server that only listens on IPv4 when its name also has an IPv6 address', async (t) => {
  const server = await startServer('normal')
  t.after(server.close)

  const status = await query({ host: 'dual.example', port: server.port })
  assert.strictEqual(status.onlinePlayers, 3)
})

test('dns: international names are sent in ASCII form', async (t) => {
  let handshake = ''
  const server = await startServer('normal', (data) => { handshake = data.toString() })
  t.after(server.close)

  await query({ host: 'münchen.example', port: server.port })
  assert.match(handshake, /xn--mnchen-3ya\.example/)
})

test('dns: servers that ignore SRV questions do not use up the query time', async (t) => {
  // They get the questions and never answer.
  const sockets = await Promise.all([1, 2, 3, 4].map(() => new Promise((resolve) => {
    const socket = dgram.createSocket('udp4')
    socket.bind(0, '127.0.0.1', () => resolve(socket))
  })))
  t.after(() => sockets.forEach(socket => socket.close()))
  process.env.MW_FAKE_DNS_SERVERS = sockets.map(socket => `127.0.0.1:${socket.address().port}`).join(',')
  t.after(() => { delete process.env.MW_FAKE_DNS_SERVERS })

  // It gets as far as looking up the address, instead of being stopped.
  await assert.rejects(query({ host: 'unknown.example' }), /unknown host/)
})
