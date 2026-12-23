'use strict'

const meta = require.main.require('./src/meta')
const routeHelpers = require.main.require('./src/routes/helpers')
const sockets = require.main.require('./src/socket.io/plugins')
const translator = require.main.require('./src/translator')

const status = require('./lib/status')

const plugin = module.exports

let app

plugin.load = async ({ app: _app, router }) => {
  app = _app

  routeHelpers.setupAdminPageRoute(router, '/admin/plugins/minecraft-widgets', (req, res) => {
    res.render('admin/plugins/minecraft-widgets', { title: '[[mw:minecraft_widgets]]' })
  })

  // For pages that may have missed an update while they had no connection.
  sockets.minecraftWidgets = { getStatus: async () => status.getKnown() }

  await status.start()
}

plugin.getConfig = async (config) => {
  const current = status.get()

  config.MinecraftWidgets = {
    ...current,
    icon: current.navbarStatus ? current.icon : null,
  }

  return config
}

// Changed settings are used at once, so the admin dashboard doesn't have to ask
// for a restart.
plugin.setSettings = async (data) => {
  if (data.plugin === 'minecraft-widgets') data.quiet = true

  return data
}

plugin.addAdminNavigation = async (header) => {
  header.plugins.push({
    route: '/plugins/minecraft-widgets',
    icon: 'fa-cube',
    name: '[[mw:minecraft_widgets]]',
  })

  return header
}

plugin.getWidgets = async (widgets) => {
  const help = await translator.translate('[[mw:widget_status_help]]', meta.config.defaultLang || 'en-GB')

  widgets.push({
    widget: 'mw-status',
    // Like the core widgets, the name and description are not translated by
    // the widgets page.
    name: 'Minecraft Basic Status',
    description: 'Lists information on a Minecraft server.',
    // Not a template: the admin search would list it as a page, and the whole
    // widgets page fails when a template is missing, such as after an update
    // without a rebuild.
    content: `<p class="form-text">${help}</p>`,
  })

  return widgets
}

plugin.renderStatus = async (widget) => {
  // NodeBB doesn't translate widget HTML, so we translate our own strings
  // here. Don't translate the finished HTML: it contains the server name and
  // other text from outside, and any [[...]] tokens in it would turn into
  // markup.
  const config = widget.templateData && widget.templateData.config
  const lang = (config && config.userLang) || meta.config.defaultLang || 'en-GB'
  const [txPlayers, txPlayersOnline, txOnline, txOffline] = await Promise.all([
    translator.translate('[[mw:players]]', lang),
    translator.translate('[[mw:players_online]]', lang),
    translator.translate('[[global:online]]', lang),
    translator.translate('[[global:offline]]', lang),
  ])

  widget.html = await app.renderAsync('widgets/mw-status', {
    ...status.get(),
    txPlayers,
    txPlayersOnline,
    txOnline,
    txOffline,
  })

  return widget
}
