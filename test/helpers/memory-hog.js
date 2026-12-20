'use strict'

// Stands in for lib/query-process.js in a test: uses more and more memory
// and never answers.

const keep = []
process.on('message', () => {
  setInterval(() => {
    keep.push(Array.from({ length: 200000 }, (_, i) => ({ i, s: 'x' + i })))
  }, 1)
})
process.on('disconnect', () => process.exit(0))
