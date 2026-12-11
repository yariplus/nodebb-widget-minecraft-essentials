'use strict'

// Shows a mini server status in the main navigation and keeps the player
// counts on the page up to date.

$(function () {
	const mw = config.MinecraftWidgets

	function iconHtml (status) {
		if (!status.isServerOnline) return '<i class="fa fa-fw fa-times-circle text-danger"></i>'
		if (mw && mw.icon) return $('<img alt="">').attr('src', mw.icon).prop('outerHTML')
		return '<i class="fa fa-fw fa-check-circle text-success"></i>'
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

	function addNavbarStatus () {
		const nav = $('#main-nav')
		if (!nav.length || nav.find('.mw-navbar-status').length) return

		const item = $(
			'<li class="nav-item mx-2 mw-navbar-status">' +
				'<a class="nav-link navigation-link d-flex gap-2 justify-content-between align-items-center" href="#" role="button">' +
					'<span class="d-flex gap-2 align-items-center text-nowrap truncate-open">' +
						'<span class="position-relative mw-navbar-icon"></span>' +
						'<span class="nav-text small visible-open fw-semibold text-truncate servername"></span>' +
					'</span>' +
					'<span class="visible-open badge rounded-1 bg-primary"><span class="mwOnlinePlayers"></span>/<span class="mwMaxPlayers"></span></span>' +
				'</a>' +
			'</li>'
		)

		item.attr('title', mw.name)
		item.find('.servername').text(mw.address)
		item.find('.mw-navbar-icon').html(iconHtml(mw))
		item.find('.mwOnlinePlayers').text(mw.onlinePlayers)
		item.find('.mwMaxPlayers').text(mw.maxPlayers)

		// Clicking the status copies the server address.
		item.find('a').on('click', function (e) {
			e.preventDefault()
			copy(mw.address).then(function () {
				require(['alerts'], function (alerts) {
					alerts.success('[[mw:address_copied]]')
				})
			}, function () {})
		})

		nav.append(item)
	}

	if (mw && mw.navbarStatus && mw.address) addNavbarStatus()

	socket.on('mw.StatusUpdate', function (status) {
		$('.mwOnlinePlayers').text(status.onlinePlayers)
		$('.mwMaxPlayers').text(status.maxPlayers)
		$('.mw-navbar-icon').html(iconHtml(status))

		$('.mw-status-icon').each(function () {
			const el = $(this)
			const icon = el.attr('data-icon')

			if (!status.isServerOnline) {
				el.html('<i class="fa fa-exclamation-circle text-danger"></i>')
			} else if (icon) {
				el.html($('<img alt="">').attr('src', icon))
			} else {
				el.html('<i class="fa fa-check-circle text-success"></i>')
			}
		})
	})
})
