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

  // For pages that lost their connection and may have missed an update.
  sockets.minecraftWidgets = { getStatus: async () => status.get().state }

  await status.start()
}

plugin.getConfig = async (config) => {
  const { settings, state } = status.get()

  config.MinecraftWidgets = {
    navbarStatus: settings.navbarStatus,
    name: settings.name,
    address: settings.address,
    isServerOnline: state.isServerOnline,
    onlinePlayers: state.onlinePlayers,
    maxPlayers: state.maxPlayers,
    icon: settings.navbarStatus ? state.icon : null,
  }

  return config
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
  widgets.push({
    widget: 'mw-status',
    // Like the core widgets, the name and description are not translated by
    // the widgets page.
    name: 'Minecraft Basic Status',
    description: 'Lists information on a Minecraft server.',
    content: await translator.translate(
      await app.renderAsync('admin/widgets/mw-status', {}),
      meta.config.defaultLang || 'en-GB'
    ),
  })

  return widgets
}

plugin.renderStatus = async (widget) => {
  const { settings, state } = status.get()

  // NodeBB doesn't translate widget HTML, so we translate our own strings
  // here. Don't translate the finished HTML: it contains the server name and
  // other text from outside, and any [[...]] tokens in it would turn into
  // markup.
  const locals = widget.res && widget.res.locals
  const lang = (locals && locals.config && locals.config.userLang) || meta.config.defaultLang || 'en-GB'
  const [txPlayers, txPlayersOnline] = await Promise.all([
    translator.translate('[[mw:players]]', lang),
    translator.translate('[[mw:players_online]]', lang),
  ])

  widget.html = await app.renderAsync('widgets/mw-status', {
    ...state,
    name: settings.name,
    address: settings.address,
    txPlayers,
    txPlayersOnline,
  })

  return widget
}
