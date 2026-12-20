'use strict'

// Runs in a child process started by query.js: waits for the server to query,
// then sends back the cleaned result. Nothing from NodeBB is loaded here.

const dns = require('dns')
const net = require('net')

const { GameDig } = require('gamedig')

const { cleanIcon, cleanCount } = require('./parse')

const DEFAULT_PORT = 25565
const SRV_PREFIX = '_minecraft._tcp.'

// Finds the address and port to query. Without a port, the server's SRV record
// decides, as it does for the Minecraft client.
async function resolveTarget ({ host, port }) {
  let lookupHost = host

  if (!port && !net.isIP(host)) {
    try {
      const records = await dns.promises.resolveSrv(SRV_PREFIX + host)
      if (records.length) {
        records.sort((a, b) => a.priority - b.priority || b.weight - a.weight)
        lookupHost = records[0].name
        port = records[0].port
      }
    } catch (err) {
      // No SRV record, so just use the host.
    }
  }

  const { address } = await dns.promises.lookup(lookupHost)

  return {
    type: 'minecraft',
    host, // Sent in the handshake, as the client does.
    address,
    port: port || DEFAULT_PORT,
    givenPortOnly: true,
  }
}

async function run (target) {
  const result = await GameDig.query(await resolveTarget(target))
  const ping = (result.raw && result.raw.vanilla && result.raw.vanilla.raw) || {}

  return {
    onlinePlayers: cleanCount(result.numplayers),
    maxPlayers: cleanCount(result.maxplayers),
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
