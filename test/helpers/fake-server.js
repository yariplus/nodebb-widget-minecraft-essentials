'use strict'

// A fake Minecraft server that answers the status ping.
//
// Modes:
//   normal  answers with 3/20 players and a 64x64 icon
//   flood   claims a huge reply and sends data as fast as it can
//   silent  accepts the connection and never answers
//
// Run it with child_process.fork to keep its work out of the test's process:
// it sends its port to the parent once it is listening.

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

function statusPacket () {
  const json = Buffer.from(JSON.stringify({
    version: { name: '1.21', protocol: 767 },
    players: { max: 20, online: 3 },
    description: { text: 'Test server' },
    favicon: dataUri(makePng(64, 64)),
  }))
  const body = Buffer.concat([varint(0), varint(json.length), json])
  return Buffer.concat([varint(body.length), body])
}

function startServer (mode) {
  const server = net.createServer((socket) => {
    socket.on('error', () => {})
    socket.once('data', () => {
      if (mode === 'normal') {
        socket.write(statusPacket())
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

if (process.send && process.env.MW_FAKE_SERVER) {
  startServer(process.env.MW_FAKE_SERVER).then(({ port }) => process.send(port))
}

module.exports = { startServer }
