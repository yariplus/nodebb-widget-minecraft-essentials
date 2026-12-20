'use strict'

// Queries the Minecraft server in a worker thread.
//
// GameDig keeps reading for as long as the server keeps sending, so a server
// that floods the connection could otherwise stall the forum or use up its
// memory. The worker has its own memory limit and is stopped after
// QUERY_TIMEOUT, so the worst it can do is fail the query.

const path = require('path')
const { Worker } = require('worker_threads')

const { cleanIcon, cleanCount } = require('./parse')

const QUERY_TIMEOUT = 20000
const WORKER = path.join(__dirname, 'query-worker.js')

// Resolves with { onlinePlayers, maxPlayers, icon }, or rejects if the
// server could not be queried.
function query (target, { timeout = QUERY_TIMEOUT } = {}) {
  return new Promise((resolve, reject) => {
    let done = false
    let timer = null
    let worker

    const finish = (err, status) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (worker) worker.terminate().catch(() => {})

      if (err) return reject(err)

      // Checked again here, in case the worker ever sends something else.
      resolve({
        onlinePlayers: cleanCount(status.onlinePlayers),
        maxPlayers: cleanCount(status.maxPlayers),
        icon: cleanIcon(status.icon),
      })
    }

    try {
      worker = new Worker(WORKER, {
        workerData: { host: target.host, port: target.port },
        resourceLimits: { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16 },
      })
    } catch (err) {
      return finish(err)
    }

    // Do not keep NodeBB from shutting down.
    worker.unref()

    timer = setTimeout(() => finish(new Error('The query timed out')), timeout)

    worker.on('message', (message) => {
      if (message && message.status) finish(null, message.status)
      else finish(new Error((message && message.error) || 'The query failed'))
    })
    worker.on('error', err => finish(err))
    worker.on('exit', code => finish(new Error(`The query stopped early (exit code ${code})`)))
  })
}

module.exports = { query, QUERY_TIMEOUT }
