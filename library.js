'use strict'

const meta = require.main.require('./src/meta')
const routeHelpers = require.main.require('./src/routes/helpers')
const translator = require.main.require('./src/translator')

const status = require('./lib/status')

const plugin = module.exports

let app

plugin.load = async ({ app: _app, router }) => {
  app = _app

  routeHelpers.setupAdminPageRoute(router, '/admin/plugins/minecraft-widgets', (req, res) => {
    res.render('admin/plugins/minecraft-widgets', { title: '[[mw:minecraft_widgets]]' })
  })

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

  // Widget HTML is not run through the translator by NodeBB. Only the
  // plugin's own strings are translated: the whole HTML must not be, since it
  // holds text from the settings and from the queried server, and translator
  // tokens in that text would be expanded into markup.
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
