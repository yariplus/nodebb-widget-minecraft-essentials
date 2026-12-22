'use strict'

define('admin/plugins/minecraft-widgets', ['settings', 'alerts'], function (settings, alerts) {
	const ACP = {}

	ACP.init = function () {
		const form = $('.minecraft-widgets-settings')
		const saveBtn = $('#save')

		// Until the settings have loaded, saving would erase them, and loading
		// would overwrite anything typed in the meantime. The fields can't be
		// disabled for this, because disabled fields are not filled in.
		saveBtn.prop('disabled', true)
		form.prop('inert', true)

		let loaded = false
		let attempts = 0

		function load () {
			const attempt = ++attempts
			settings.load('minecraft-widgets', form, function (err) {
				// A newer attempt is about to fill in the form again.
				if (attempt !== attempts) return
				if (err) return alerts.error(err)
				loaded = true
				saveBtn.prop('disabled', false)
				form.prop('inert', false)
			})
		}

		// The answer never comes if the connection is lost in the meantime.
		$(window).off('action:reconnected.mw').on('action:reconnected.mw', function () {
			if (!loaded && form[0].isConnected) load()
		})
		load()

		saveBtn.on('click', function () {
			// The browser points out an address or port that can't work.
			if (!form[0].reportValidity()) return

			settings.save('minecraft-widgets', form, function (err) {
				if (err) return alerts.error(err)
				alerts.success('[[admin/admin:changes-saved]]')
			})
		})
	}

	return ACP
})
