# Minecraft Widgets

Shows the status of one Minecraft server on a NodeBB forum: a status widget, and an optional mini status in the site navigation.

The forum queries the server directly, so nothing has to be installed on the Minecraft server. Queries are made with [GameDig](https://github.com/gamedig/node-gamedig).

This plugin is for small forums with a single Minecraft server. For more advanced features, use [nodebb-plugin-minecraft-integration](https://www.npmjs.com/package/nodebb-plugin-minecraft-integration) instead, which talks to a companion plugin on the Minecraft server.

Requires NodeBB 4.14 or later.

## Setup

1. Install and activate the plugin, then rebuild and restart NodeBB.
2. Go to Admin → Plugins → Minecraft Widgets and enter the server name and address. The port is only needed when the server does not use 25565.
3. Go to Admin → Extend → Widgets and drag "Minecraft Basic Status" into a widget area.

The server is queried once a minute, in a short-lived child process with its own memory limit and a time limit, so a server that misbehaves can't slow down the forum. Only a 64x64 PNG is accepted as the server icon, as in the Minecraft client. When the server hides its player counts, they show as `?/?`. Open pages update without a reload, both when the status changes and when the settings do. When NodeBB runs several processes, only the primary process on each host queries the server and shares the result with the others.

## Settings

| Setting | What it does |
|---|---|
| Server Name | The name shown in the widget. |
| Server Address | The address players connect to. `host:port`, IPv6 and `[ipv6]:port` are accepted. |
| Port | Overrides the port, and is added to the address that visitors see and copy, unless it is only the query port of the server. When empty or 25565, the server's `_minecraft._tcp` SRV record is used if there is one, as in the Minecraft client. |
| Show status in the navigation? | Adds the online indicator, address and player count to the main navigation and the mobile menu. Clicking it copies the address. |
| Show server icon? | Uses the server's icon in place of the green check mark while the server is online. |

The name, address, status and player count are sent to every visitor, also when the widget is only shown to some groups. Don't enter a server whose address has to stay secret.

## Upgrading from 1.x

Settings saved by 1.x are converted the first time the plugin starts. "Query Port" is now "Port", the port that players connect to. The "Skip ServerQuery" setting has been removed, since the plugin now tries both the status ping and the query protocol on its own.

Removed in 2.0:

- The "Minecraft Map" widget (`mw-map`). A map widget left in a widget area can leave an empty box on the forum. To remove it, go to Admin → Extend → Widgets and press "Save changes" once; the page doesn't list it. NodeBB then also removes the widgets of other plugins that are turned off.
- The avatar CDN and ping expiry settings, which only the removed features used.

## Development

`npm test` runs the unit tests.
