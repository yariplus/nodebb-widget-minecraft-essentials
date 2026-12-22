'use strict'

// Shows a mini server status in the main navigation and keeps the status on
// the page up to date.

$(function () {
	// What the page shows: the server's name, address and status. Missing when
	// the plugin was turned off without a rebuild.
	const mw = config.MinecraftWidgets
	if (!mw) return

	// The last update from the forum. Null until the page is connected.
	let latest = null

	function navIconHtml (status) {
		if (!status.isServerOnline) return '<i class="fa fa-fw fa-times-circle text-danger"></i>'
		if (status.icon) return $('<img alt="">').attr('src', status.icon).prop('outerHTML')
		return '<i class="fa fa-fw fa-check-circle text-success"></i>'
	}

	function widgetIconHtml (status) {
		if (!status.isServerOnline) return '<i class="fa fa-exclamation-circle text-danger"></i>'
		if (status.icon) return $('<img alt="">').attr('src', status.icon).prop('outerHTML')
		return '<i class="fa fa-check-circle text-success"></i>'
	}

	function legacyCopy (text) {
		const el = $('<textarea>').val(text).css({ position: 'fixed', opacity: 0 }).appendTo('body')
		el[0].select()
		const copied = document.execCommand('copy')
		el.remove()
		return copied ? Promise.resolve() : Promise.reject(new Error('copy failed'))
	}

	// The clipboard API is refused on plain http and in some embedded browsers.
	function copy (text) {
		if (!navigator.clipboard) return legacyCopy(text)
		return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text) })
	}

	function onClick (e) {
		e.preventDefault()
		copy(mw.address).then(function () {
			require(['alerts'], function (alerts) {
				alerts.success('[[mw:address_copied]]')
			})
		}, function () {})
	}

	function makeItem (mobile) {
		const item = $(
			'<li class="nav-item mw-navbar-status">' +
				'<a class="nav-link navigation-link d-flex gap-2 justify-content-between align-items-center" href="#" role="button">' +
					'<span class="d-flex gap-2 align-items-center text-nowrap truncate-open">' +
						'<span class="position-relative mw-navbar-icon"></span>' +
						'<span class="nav-text small visible-open fw-semibold text-truncate servername"></span>' +
					'</span>' +
					'<span class="visible-open badge rounded-1 bg-primary mw-players"><span class="mwOnlinePlayers"></span>/<span class="mwMaxPlayers"></span></span>' +
				'</a>' +
			'</li>'
		)

		item.addClass(mobile ? 'mw-navbar-status-mobile' : 'mx-2')
		if (mobile) item.find('a').addClass('px-3 py-2')

		item.attr('title', mw.name)
		item.find('.servername').text(mw.address)
		item.find('.mw-navbar-icon').html(navIconHtml(mw))
		item.find('.mwOnlinePlayers').text(mw.onlinePlayers)
		item.find('.mwMaxPlayers').text(mw.maxPlayers)
		item.find('a').on('click', onClick)

		require(['translator'], function (translator) {
			translator.translate('[[mw:players_online]]', function (text) {
				item.find('.mw-players').attr({ title: text, 'aria-label': text })
			})
		})

		return item
	}

	function updateNavbarStatus () {
		const items = $('.mw-navbar-status')

		if (!mw.navbarStatus || !mw.address) {
			items.remove()
			return
		}

		items.each(function () {
			// Bootstrap moves the title once the item has a tooltip.
			const title = this.hasAttribute('data-bs-original-title') ? 'data-bs-original-title' : 'title'
			this.setAttribute(title, mw.name)
		})
		items.find('.servername').text(mw.address)
		items.find('.mw-navbar-icon').html(navIconHtml(mw))

		// Desktop sidebar.
		const nav = $('#main-nav')
		if (nav.length && !nav.find('.mw-navbar-status').length) nav.append(makeItem(false))

		// Harmony's mobile menu, in the bottom bar.
		$('.bottombar-nav .navigation-dropdown').each(function () {
			const menu = $(this)
			if (!menu.find('.mw-navbar-status').length) menu.append(makeItem(true))
		})
	}

	updateNavbarStatus()

	function showStatus (status) {
		latest = status
		Object.assign(mw, status)

		updateNavbarStatus()
		$('.mw-name').text(mw.name)
		$('.mw-address').text(mw.address)
		$('.mw-status-icon').html(widgetIconHtml(mw))
		$('.mwOnlinePlayers').text(mw.onlinePlayers)
		$('.mwMaxPlayers').text(mw.maxPlayers)
	}

	socket.on('mw.StatusUpdate', showStatus)

	// Updates sent while there was no connection are lost, also those between
	// loading the page and connecting, so ask for the status.
	function askStatus () {
		socket.emit('plugins.minecraftWidgets.getStatus', {}, function (err, status) {
			if (!err && status) showStatus(status)
		})
	}
	$(window).on('action:connected action:reconnected', askStatus)
	if (socket.connected) askStatus()

	// An update can also arrive while the next page is still loading. The widget
	// on that page then has the status from before it.
	$(window).on('action:ajaxify.end', function () {
		if (latest && socket.connected) showStatus(latest)
	})
})
