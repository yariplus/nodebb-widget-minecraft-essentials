'use strict'

// Queries the Minecraft server in a short-lived child process
// (lib/query-process.js).
//
// GameDig keeps reading for as long as the server keeps sending, so a server
// that floods the connection could otherwise stall the forum or use up its
// memory. The child process has its own memory limit (MEMORY_MB) and is
// stopped after QUERY_TIMEOUT, so the worst it can do is fail the query.
//
// A worker thread is not enough: its memory limit is ignored when NodeBB runs
// with --max-old-space-size, which is often set in NODE_OPTIONS. The flag
// given to the child below wins over NODE_OPTIONS.

const path = require('path')
const { fork } = require('child_process')

const { cleanIcon, cleanCount } = require('./parse')

const SCRIPT = path.join(__dirname, 'query-process.js')

// The child normally gives up on its own after about 4 seconds. It can take up
// to 24 when everything is slow and the name has two addresses. This stops a
// query that is stuck.
const QUERY_TIMEOUT = 30000

// A query normally needs less than 20 MB.
const MEMORY_MB = 128

// Resolves with { onlinePlayers, maxPlayers, icon, queryOnly }, or rejects if
// the server could not be queried. `script` is only changed by the tests.
function query (target, { timeout = QUERY_TIMEOUT, script = SCRIPT } = {}) {
  return new Promise((resolve, reject) => {
    let done = false
    let timer = null
    let child

    const finish = (err, status) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')

      if (err) return reject(err)

      // Checked again here, in case the child ever sends something else.
      resolve({
        onlinePlayers: cleanCount(status.onlinePlayers),
        maxPlayers: cleanCount(status.maxPlayers),
        icon: cleanIcon(status.icon),
        queryOnly: status.queryOnly === true,
      })
    }

    try {
      child = fork(script, [], {
        // Don't pass on NodeBB's own flags, like --inspect or a larger memory limit.
        execArgv: [`--max-old-space-size=${MEMORY_MB}`],
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      })
    } catch (err) {
      return finish(err)
    }

    timer = setTimeout(() => finish(new Error('The query timed out')), timeout)

    child.once('message', (message) => {
      if (message && message.status) finish(null, message.status)
      else finish(new Error((message && message.error) || 'The query failed'))
    })
    child.on('error', err => finish(err))
    child.on('exit', (code, signal) => {
      finish(new Error(`The query process stopped early (${signal || `exit code ${code}`})`))
    })

    child.send({ host: target.host, port: target.port }, (err) => {
      if (err) finish(err)
    })
  })
}

module.exports = { query, QUERY_TIMEOUT, MEMORY_MB }
