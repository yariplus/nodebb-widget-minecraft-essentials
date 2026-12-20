'use strict'

define('admin/plugins/minecraft-widgets', ['settings', 'alerts'], function (settings, alerts) {
	const ACP = {}

	ACP.init = function () {
		const form = $('.minecraft-widgets-settings')

		settings.load('minecraft-widgets', form)

		$('#save').on('click', function () {
			settings.save('minecraft-widgets', form, function () {
				alerts.success('[[admin/admin:changes-saved]]')
			})
		})
	}

	return ACP
})
