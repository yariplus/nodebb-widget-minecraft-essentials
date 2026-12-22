'use strict'

// Runs in a child process started by query.js: waits for the server to query,
// then sends back the cleaned result. Nothing from NodeBB is loaded here.

const dns = require('dns')
const net = require('net')

const { GameDig, protocols } = require('gamedig')

const { DEFAULT_PORT, cleanIcon, cleanCount } = require('./parse')

const SRV_PREFIX = '_minecraft._tcp.'

// Without a limit, a DNS server that ignores SRV questions would use up the
// whole time query.js gives us.
const resolver = new dns.promises.Resolver({ timeout: 2000, tries: 2 })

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
    try {
      const records = await resolver.resolveSrv(SRV_PREFIX + host)
      if (records.length) {
        records.sort((a, b) => a.priority - b.priority || b.weight - a.weight)
        lookupHost = records[0].name
        port = records[0].port
      }
    } catch (err) {
      // No SRV record, so just use the host.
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

async function queryTarget ({ host, addresses, port }) {
  // Try twice, so that one lost reply doesn't show the server as offline.
  for (const address of [...addresses, ...addresses]) {
    try {
      return await GameDig.query({
        type: 'minecraft',
        host, // Sent in the handshake, as the client does.
        address,
        port,
        givenPortOnly: true,
      })
    } catch (err) {
      // GameDig only says that it failed, so there is nothing to keep.
    }
  }

  throw new Error(`No answer from ${addresses.join(' or ')} on port ${port}`)
}

async function run (target) {
  const result = await queryTarget(await resolveTarget(target))
  const { vanilla, gamespy, bedrock } = result.raw
  const ping = (vanilla && vanilla.raw) || {}

  // GameDig reports 0 for a count it didn't get. When only the status ping was
  // answered, read the counts from there to tell the two apart.
  const players = gamespy || bedrock
    ? { online: result.numplayers, max: result.maxplayers }
    : ping.players || {}

  return {
    onlinePlayers: cleanCount(players.online),
    maxPlayers: cleanCount(players.max),
    icon: cleanIcon(ping.favicon),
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
