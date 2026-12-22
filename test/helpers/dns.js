'use strict'

// Loaded with --require into the query process by a test: makes up the DNS
// records of dual.example, with the IPv6 address first.

const dns = require('dns')

const { lookup } = dns.promises
dns.promises.lookup = async (host, options) => {
  if (host !== 'dual.example') return lookup(host, options)
  const found = [{ address: '::1', family: 6 }, { address: '127.0.0.1', family: 4 }]
  return options && options.all ? found : found[0]
}
