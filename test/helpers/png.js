'use strict'

// Builds small PNG files for the tests.

const zlib = require('zlib')

function chunk (type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(zlib.crc32(body))
  return Buffer.concat([length, body, crc])
}

// A plain RGB image. `before` and `after` are extra chunks put around the
// image data, `trailing` is appended after the end of the file.
function makePng (width, height, { before = [], after = [], trailing = null } = {}) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 2 // RGB

  const row = Buffer.alloc(1 + width * 3, 0x40)
  row[0] = 0
  const data = zlib.deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))

  const parts = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    ...before.map(([type, body]) => chunk(type, body)),
    chunk('IDAT', data),
    ...after.map(([type, body]) => chunk(type, body)),
    chunk('IEND', Buffer.alloc(0)),
  ]
  if (trailing) parts.push(trailing)

  return Buffer.concat(parts)
}

const dataUri = png => 'data:image/png;base64,' + png.toString('base64')

module.exports = { makePng, dataUri }
