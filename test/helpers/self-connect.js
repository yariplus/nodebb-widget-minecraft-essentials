'use strict'

// Loaded with --require into the query process by a test. Connections made with
// an options object, like the ones that check a port, use the port they connect
// to as their own port as well. When nothing listens there, they connect to
// themselves. The system can pick that port by chance too.

const net = require('net')

const { connect } = net

net.connect = (options, ...rest) => {
  if (typeof options !== 'object') return connect(options, ...rest)
  return connect({ ...options, localAddress: options.host, localPort: options.port }, ...rest)
}
