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
		settings.load('minecraft-widgets', form, function (err) {
			if (err) return alerts.error(err)
			saveBtn.prop('disabled', false)
			form.prop('inert', false)
		})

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
