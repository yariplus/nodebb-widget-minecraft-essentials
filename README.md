# Minecraft Widgets

Shows the status of one Minecraft server on a NodeBB forum: a status widget, and an optional mini status in the site navigation.

The forum queries the server directly, so nothing has to be installed on the Minecraft server. Queries are made with [GameDig](https://github.com/gamedig/node-gamedig).

This plugin is for small forums with a single Minecraft server. For more advanced features, use [nodebb-plugin-minecraft-integration](https://www.npmjs.com/package/nodebb-plugin-minecraft-integration) instead, which talks to a companion plugin on the Minecraft server.

Requires NodeBB 4.

## Setup

1. Install and activate the plugin, then rebuild and restart NodeBB.
2. Go to Admin → Plugins → Minecraft Widgets and enter the server name and address. The port is only needed when the server does not use 25565.
3. Go to Admin → Extend → Widgets and drag "Minecraft Basic Status" into a widget area.

The server is queried once a minute. Player counts and the online indicator update on open pages without a reload.

## Settings

| Setting | What it does |
|---|---|
| Server Name | The name shown in the widget. |
| Server Address | The address players connect to. `host:port` is accepted. |
| Port | Overrides the port. Leave empty to use 25565 or the server's SRV record. |
| Show status in the navigation? | Adds the online indicator, address and player count to the main navigation. Clicking it copies the address. |
| Show server icon? | Uses the server's icon in place of the green check mark while the server is online. |

## Upgrading from 1.x

Settings saved by 1.x are read as they are. The "Skip ServerQuery" setting is gone: the status ping and the query protocol are both tried automatically.
