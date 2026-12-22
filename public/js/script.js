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
	const text = { online: 'Online', offline: 'Offline', playersOnline: 'Players online' }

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

	function legacyCopy (address, link) {
		const focused = document.activeElement
		// An open side menu keeps the focus to itself, so the field has to be
		// in there to be copied from.
		const parent = $(link).closest('.offcanvas.show')
		const el = $('<textarea>').val(address).css({ position: 'fixed', opacity: 0 }).appendTo(parent.length ? parent : 'body')
		el[0].select()
		const copied = document.activeElement === el[0] && document.execCommand('copy')
		el.remove()
		if (focused) focused.focus({ preventScroll: true })
		return copied ? Promise.resolve() : Promise.reject(new Error('copy failed'))
	}

	// The clipboard API is refused on plain http and in some embedded browsers.
	function copy (address, link) {
		if (!navigator.clipboard) return legacyCopy(address, link)
		return navigator.clipboard.writeText(address).catch(function () { return legacyCopy(address, link) })
	}

	function copyAddress (e) {
		e.preventDefault()
		const address = mw.address
		copy(address, e.currentTarget).then(function () {
			require(['alerts'], function (alerts) {
				alerts.success('[[mw:address_copied]]')
			})
		}, function () {
			require(['alerts', 'translator'], function (alerts, translator) {
				alerts.info(translator.compile('mw:address_copy_manually', address), 20000)
			})
		})
	}

	// On the body, because Persona copies the items to its mobile menu without
	// their handlers.
	$(document.body).on('click', '.mw-navbar-status a', copyAddress)
	$(document.body).on('keydown', '.mw-navbar-status a', function (e) {
		// The browser already turns Enter into a click.
		if (e.key !== ' ') return
		e.preventDefault()
		if (!e.originalEvent.repeat) copyAddress(e)
	})

	function makeItem () {
		return $(
			'<li class="nav-item mw-navbar-status">' +
				'<a class="nav-link navigation-link d-flex gap-2 justify-content-between align-items-center" href="#" role="button">' +
					'<span class="d-flex gap-2 align-items-center text-nowrap truncate-open">' +
						'<span class="position-relative mw-navbar-icon"></span>' +
						'<span class="nav-text small visible-open fw-semibold text-truncate servername" dir="ltr"></span>' +
					'</span>' +
					'<span class="visible-open badge rounded-1 bg-primary mw-players"><span class="mwOnlinePlayers"></span>/<span class="mwMaxPlayers"></span></span>' +
				'</a>' +
			'</li>'
		)
	}

	// Harmony only sets up the tooltips of its closed sidebar for the items that
	// are there when the page loads.
	function addTooltip (item) {
		const sidebar = item.closest('.sidebar')
		if (!sidebar.length) return

		item.tooltip({
			trigger: 'manual',
			animation: false,
			placement: $('html').attr('data-dir') === 'rtl' ? 'left' : 'right',
		})
		item.on('mouseenter', function () {
			if (!sidebar.hasClass('open')) item.tooltip('show')
		})
		item.on('click mouseleave', function () { item.tooltip('hide') })
	}

	function updateNavbarStatus () {
		const items = $('.mw-navbar-status')

		if (!mw.navbarStatus || !mw.address) {
			items.filter('[data-bs-original-title]').tooltip('dispose')
			items.remove()
			return
		}

		const title = `${mw.name} (${mw.address})`

		// Harmony's and Persona's main navigation. Peace has two of them with the
		// same id, one for desktop and one for mobile.
		$('[id="main-nav"]').each(function () {
			if ($(this).find('.mw-navbar-status').length) return
			const item = makeItem().attr('title', title).appendTo(this)
			if (item.closest('.sidebar').length) item.addClass('mx-2')
			else item.find('a').addClass('px-2')
			addTooltip(item)
		})

		// The mobile menus of Harmony and Persona.
		$('.bottombar-nav .navigation-dropdown, #menu [data-section="navigation"] > ul').each(function () {
			if ($(this).find('.mw-navbar-status').length) return
			const item = makeItem().appendTo(this)
			if (item.closest('.bottombar-nav').length) item.addClass('mw-navbar-status-mobile').find('a').addClass('px-3 py-2')
		})

		const label = [
			mw.name,
			mw.address,
			mw.isServerOnline ? text.online : text.offline,
			`${text.playersOnline}: ${mw.onlinePlayers}/${mw.maxPlayers}`,
		].join(', ')

		$('.mw-navbar-status').each(function () {
			const item = $(this)
			// Bootstrap moves the title once the item has a tooltip.
			item.attr(this.hasAttribute('data-bs-original-title') ? 'data-bs-original-title' : 'title', title)
			item.find('a').attr('aria-label', label)
			item.find('.servername').text(mw.address)
			item.find('.mw-navbar-icon').html(navIconHtml(mw))
			item.find('.mw-players').attr('title', text.playersOnline)
			item.find('.mwOnlinePlayers').text(mw.onlinePlayers)
			item.find('.mwMaxPlayers').text(mw.maxPlayers)
		})
	}

	updateNavbarStatus()

	require(['translator'], function (translator) {
		Promise.all([
			translator.translate('[[global:online]]'),
			translator.translate('[[global:offline]]'),
			translator.translate('[[mw:players_online]]'),
		]).then(function (texts) {
			[text.online, text.offline, text.playersOnline] = texts
			updateNavbarStatus()
		})
	})

	function showStatus (status) {
		latest = status
		Object.assign(mw, status)

		updateNavbarStatus()
		$('.mw-name').text(mw.name)
		$('.mw-address').text(mw.address)
		$('.mw-status-icon').html(widgetIconHtml(mw)).each(function () {
			this.setAttribute('aria-label', this.getAttribute(mw.isServerOnline ? 'data-online' : 'data-offline') || '')
		})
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
