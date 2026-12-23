'use strict'

const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')

test('templates: admin templates that are not a page are in partials/', () => {
  // The admin search links to all the others, so each of them needs a route.
  const admin = path.join(__dirname, '../public/templates/admin')
  const pages = fs.readdirSync(admin, { recursive: true })
    .map(file => file.split(path.sep).join('/'))
    .filter(file => file.endsWith('.tpl') && !file.startsWith('partials/'))

  assert.deepStrictEqual(pages, ['plugins/minecraft-widgets.tpl'])
})
