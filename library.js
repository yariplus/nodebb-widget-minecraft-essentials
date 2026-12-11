'use strict'

const routeHelpers = require.main.require('./src/routes/helpers')

const status = require('./lib/status')

const plugin = module.exports

let app

plugin.load = async ({ app: _app, router }) => {
  app = _app

  routeHelpers.setupAdminPageRoute(router, '/admin/plugins/minecraft-widgets', (req, res) => {
    res.render('admin/plugins/minecraft-widgets', { title: 'Minecraft Widgets' })
  })

  await status.start()
}

// Query again as soon as the settings are saved.
plugin.settingsSet = async ({ plugin: hash }) => {
  if (hash === 'minecraft-widgets') await status.start()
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
    icon: settings.navbarStatus && settings.showIcon ? state.icon : null,
  }

  return config
}

plugin.addAdminNavigation = async (header) => {
  header.plugins.push({
    route: '/plugins/minecraft-widgets',
    icon: 'fa-cube',
    name: 'Minecraft Widgets',
  })

  return header
}

plugin.getWidgets = async (widgets) => {
  widgets.push({
    widget: 'mw-status',
    name: 'Minecraft Basic Status',
    description: 'Lists information on a Minecraft server.',
    content: await app.renderAsync('admin/widgets/mw-status', {}),
  })

  return widgets
}

plugin.renderStatus = async (widget) => {
  const { settings, state } = status.get()

  widget.html = await app.renderAsync('widgets/mw-status', {
    ...state,
    name: settings.name,
    address: settings.address,
    icon: settings.showIcon ? state.icon : null,
  })

  return widget
}

