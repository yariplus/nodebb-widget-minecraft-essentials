'use strict'

// A fake Minecraft server that answers the status ping.
//
// Modes:
//   normal  answers with 3/20 players and a 64x64 icon
//   hidden  like normal, but leaves out the player counts
//   flaky   like normal, but drops the first connection
//   split   like normal, but sends the last byte separately
//   flood   claims a huge reply and sends data as fast as it can
//   silent  accepts the connection and never answers
//   closed  closes the connection, like a server with enable-status=false
//
// Run it with child_process.fork to keep its work out of the test's process:
// it sends its port to the parent once it is listening.

const dgram = require('dgram')
const net = require('net')

const { makePng, dataUri } = require('./png')

function varint (n) {
  const out = []
  do {
    let byte = n & 0x7f
    n = Math.floor(n / 128)
    if (n) byte |= 0x80
    out.push(byte)
  } while (n)
  return Buffer.from(out)
}

function statusPacket (mode) {
  const json = Buffer.from(JSON.stringify({
    version: { name: '1.21', protocol: 767 },
    players: mode === 'hidden' ? undefined : { max: 20, online: 3 },
    description: { text: 'Test server' },
    favicon: dataUri(makePng(64, 64)),
  }))
  const body = Buffer.concat([varint(0), varint(json.length), json])
  return Buffer.concat([varint(body.length), body])
}

// `onData` gets the first message of each connection.
function startServer (mode, onData = () => {}) {
  let connections = 0
  const server = net.createServer((socket) => {
    connections++
    socket.on('error', () => {})
    socket.setNoDelay()
    socket.once('data', (data) => {
      onData(data)
      if (mode === 'closed' || (mode === 'flaky' && connections === 1)) {
        socket.destroy()
      } else if (['normal', 'hidden', 'flaky'].includes(mode)) {
        socket.write(statusPacket(mode))
      } else if (mode === 'split') {
        const packet = statusPacket(mode)
        socket.write(packet.subarray(0, -1))
        setTimeout(() => socket.write(packet.subarray(-1)), 50)
      } else if (mode === 'flood') {
        socket.write(Buffer.concat([varint(2 ** 31 - 1), varint(0), varint(2 ** 31 - 10)]))
        const filler = Buffer.alloc(1 << 20, 0x41)
        const pump = () => { while (!socket.destroyed && socket.write(filler)) {} }
        socket.on('drain', pump)
        pump()
      }
    })
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, close: () => server.close() }))
  })
}

// Answers the query protocol (UDP) on the same port with 7/50 players, like a
// server behind a proxy. `gamePort` is the port it says players join through.
// By default that is the one it answers on.
function startQueryServer (port = 0, gamePort) {
  const socket = dgram.createSocket('udp4')
  socket.on('message', (message, from) => {
    if (message.readUInt16BE(0) !== 0xfefd) return
    const type = message[2]
    const id = message.subarray(3, 7)
    const body = type === 9
      ? Buffer.from('12345\0')
      : Buffer.from(`splitnum\0\x80\0hostname\0Test\0numplayers\x007\0maxplayers\x0050\0hostport\0${gamePort || socket.address().port}\0\0\x01player_\0\0\0`, 'latin1')
    socket.send(Buffer.concat([Buffer.from([type]), id, body]), from.port, from.address)
  })

  return new Promise((resolve) => {
    socket.bind(port, '127.0.0.1', () => resolve({ port: socket.address().port, close: () => socket.close() }))
  })
}

if (process.send && process.env.MW_FAKE_SERVER) {
  startServer(process.env.MW_FAKE_SERVER).then(({ port }) => process.send(port))
}

module.exports = { startServer, startQueryServer }
