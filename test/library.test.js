'use strict'

const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

// Loads library.js with stand-ins for the NodeBB modules it uses.
function loadLibrary () {
  const modules = {
    './src/meta': { config: {} },
    './src/routes/helpers': {},
    './src/socket.io/plugins': {},
    './src/translator': { translate: async text => text.replace(/\[\[(.+?)\]\]/g, '<$1>') },
    './src/pubsub': {},
    './src/socket.io': {},
    nconf: {},
    winston: {},
  }

  const originalRequire = require.main.require
  // Real modules still load; only the NodeBB ones are replaced.
  require.main.require = id => modules[id] || originalRequire.call(require.main, id)
  const library = require('../library')
  require.main.require = originalRequire
  return library
}

const library = loadLibrary()

test('library: every admin template is a page', () => {
  // The admin search links to all admin templates outside partials/.
  const admin = path.join(__dirname, '../public/templates/admin')
  const pages = fs.readdirSync(admin, { recursive: true })
    .map(file => file.split(path.sep).join('/'))
    .filter(file => file.endsWith('.tpl') && !file.startsWith('partials/'))

  assert.deepStrictEqual(pages, ['plugins/minecraft-widgets.tpl'])
})

test('library: the widget is offered without a built template', async () => {
  const widgets = await library.getWidgets([])

  assert.deepStrictEqual(widgets.map(({ widget, content }) => [widget, content]), [
    ['mw-status', '<p class="form-text"><mw:widget_status_help></p>'],
  ])
})

test("library: only this plugin's settings are saved without asking for a restart", async () => {
  const save = plugin => library.setSettings({ plugin, settings: {}, quiet: false })

  assert.strictEqual((await save('minecraft-widgets')).quiet, true)
  assert.strictEqual((await save('markdown')).quiet, false)
})
