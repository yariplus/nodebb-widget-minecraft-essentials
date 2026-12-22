'use strict'

// Loaded with --require into the query process by a test. Makes up the DNS
// records of dual.example, with the IPv6 address first, and gives every other
// .example name the address 127.0.0.1, except unknown.example.
// MW_FAKE_DNS_SERVERS replaces the DNS servers that are asked for SRV records.

const dns = require('dns')

const { lookup, Resolver } = dns.promises

dns.promises.lookup = async (host, options) => {
  if (!host.endsWith('.example')) return lookup(host, options)
  if (host === 'unknown.example') throw new Error('unknown host')
  const found = [{ address: '127.0.0.1', family: 4 }]
  if (host === 'dual.example') found.unshift({ address: '::1', family: 6 })
  return options && options.all ? found : found[0]
}

if (process.env.MW_FAKE_DNS_SERVERS) {
  dns.promises.Resolver = class extends Resolver {
    constructor (options) {
      super(options)
      this.setServers(process.env.MW_FAKE_DNS_SERVERS.split(','))
    }
  }
}
