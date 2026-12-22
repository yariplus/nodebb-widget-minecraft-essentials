'use strict'

define('admin/plugins/minecraft-widgets', ['settings', 'alerts'], function (settings, alerts) {
	const ACP = {}

	ACP.init = function () {
		const form = $('.minecraft-widgets-settings')
		const saveBtn = $('#save')

		// Saving before the form is filled in would erase the settings, so Save
		// stays off until they have loaded.
		saveBtn.prop('disabled', true)
		settings.load('minecraft-widgets', form, function (err) {
			if (err) return alerts.error(err)
			saveBtn.prop('disabled', false)
		})

		saveBtn.on('click', function () {
			settings.save('minecraft-widgets', form, function (err) {
				if (err) return alerts.error(err)
				alerts.success('[[admin/admin:changes-saved]]')
			})
		})
	}

	return ACP
})
