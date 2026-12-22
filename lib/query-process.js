'use strict'

// Runs in a child process started by query.js: waits for the server to query,
// then sends back the cleaned result. Nothing from NodeBB is loaded here.

const dns = require('dns')
const net = require('net')
const { domainToASCII } = require('url')

const { GameDig, protocols } = require('gamedig')

const { DEFAULT_PORT, cleanIcon, cleanCount } = require('./parse')

const SRV_PREFIX = '_minecraft._tcp.'

// Without a limit, DNS servers that ignore SRV questions would use up the
// whole time query.js gives us.
const SRV_TIMEOUT = 6000

const CONNECT_TIMEOUT = 2000

// A server that hides its player counts leaves them out of its status, and the
// Minecraft client shows "???". GameDig fails on that and reports the server
// as offline, so ignore the error once it has read the status.
const StatusPing = protocols && protocols.minecraftvanilla
if (StatusPing) {
  const run = StatusPing.prototype.run
  StatusPing.prototype.run = async function (state) {
    const empty = state.raw
    try {
      await run.call(this, state)
    } catch (err) {
      if (state.raw === empty || !state.raw || typeof state.raw !== 'object') throw err
    }
  }
}

// Finds the addresses and the port to query. Without a port, the server's SRV
// record decides, as it does for the Minecraft client.
async function resolveTarget ({ host, port }) {
  let lookupHost = host

  if (!port && !net.isIP(host)) {
    const resolver = new dns.promises.Resolver({ timeout: 2000, tries: 2 })
    const timer = setTimeout(() => resolver.cancel(), SRV_TIMEOUT)
    try {
      const records = await resolver.resolveSrv(SRV_PREFIX + host)
      if (records.length) {
        records.sort((a, b) => a.priority - b.priority || b.weight - a.weight)
        lookupHost = records[0].name
        port = records[0].port
      }
    } catch (err) {
      // No SRV record, so just use the host.
    } finally {
      clearTimeout(timer)
    }
  }

  // A name can have both an IPv4 and an IPv6 address while the server only
  // listens on one of them. The client prefers IPv4, so that goes first.
  const found = await dns.promises.lookup(lookupHost, { all: true })
  const addresses = [4, 6]
    .map(family => found.find(entry => entry.family === family))
    .filter(Boolean)
    .map(entry => entry.address)

  return { host, addresses, port: port || DEFAULT_PORT }
}

// True if something accepts connections there, even if it never answers.
function acceptsConnections (address, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: address, port, timeout: CONNECT_TIMEOUT })
    const done = (accepts) => {
      socket.destroy()
      resolve(accepts)
    }
    socket.on('connect', () => done(true))
    socket.on('timeout', () => done(false))
    socket.on('error', () => done(false))
  })
}

async function queryTarget ({ host, addresses, port }) {
  let queryOnly = null

  // Try twice, so that one lost reply doesn't show the server as offline, or
  // as a server that only answers the query protocol.
  for (const address of [...addresses, ...addresses]) {
    try {
      const result = await GameDig.query({
        type: 'minecraft',
        // Sent in the handshake. Proxies that go by the name expect the ASCII
        // form of names like münchen.example.
        host: domainToASCII(host) || host,
        address,
        port,
        givenPortOnly: true,
      })
      if (result.raw.vanilla || result.raw.bedrock) return result
      queryOnly = { ...result, address }
    } catch (err) {
      // GameDig only says that it failed, so there is nothing to keep.
    }
  }

  // Players can't join through a separate query port. But a server can also be
  // set to ignore the ping, or be too busy to answer it in time.
  if (queryOnly) return { ...queryOnly, queryOnly: !await acceptsConnections(queryOnly.address, port) }
  throw new Error(`No answer from ${addresses.join(' or ')} on port ${port}`)
}

async function run (target) {
  const result = await queryTarget(await resolveTarget(target))
  const { vanilla } = result.raw
  const ping = (vanilla && vanilla.raw) || {}

  // Prefer the counts from the status ping, which the client shows. Behind a
  // proxy, the other protocols can be answered by a single server. GameDig
  // also mixes them, and turns a missing count into 0.
  const players = vanilla
    ? ping.players || {}
    : { online: result.numplayers, max: result.maxplayers }

  return {
    onlinePlayers: cleanCount(players.online),
    maxPlayers: cleanCount(players.max),
    icon: cleanIcon(ping.favicon),
    queryOnly: result.queryOnly === true,
  }
}

// query.js stops this process once it has the answer.
process.on('message', (target) => {
  run(target).then(
    status => process.send({ status }),
    err => process.send({ error: String((err && err.message) || err).slice(0, 500) })
  )
})

// Stop if NodeBB goes away.
process.on('disconnect', () => process.exit(0))
