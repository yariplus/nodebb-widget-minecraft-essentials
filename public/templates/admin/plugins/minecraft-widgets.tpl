<div class="acp-page-container">
	<!-- IMPORT admin/partials/settings/header.tpl -->

	<div class="row m-0">
		<div id="spy-container" class="col-12 col-md-8 px-0 mb-4" tabindex="0">
			<form role="form" class="minecraft-widgets-settings" autocomplete="off">
				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">Server</h5>

					<div class="mb-3">
						<label class="form-label" for="mw-name">Server Name</label>
						<input id="mw-name" name="name" class="form-control" type="text" placeholder="A Minecraft Server">
						<p class="form-text">The name shown in the status widget.</p>
					</div>

					<div class="mb-3">
						<label class="form-label" for="mw-address">Server Address</label>
						<input id="mw-address" name="address" class="form-control" type="text" placeholder="play.example.com">
						<p class="form-text">The address that players use to connect to the server.</p>
					</div>

					<div class="mb-3">
						<label class="form-label" for="mw-queryport">Port</label>
						<input id="mw-queryport" name="queryport" class="form-control" type="number" min="1" max="65535" placeholder="25565">
						<p class="form-text">Only needed when the server does not use the default port, 25565. Leave empty to let the server's SRV record decide.</p>
					</div>
				</div>

				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">Display</h5>

					<div class="form-check form-switch mb-3">
						<input id="mw-navbarStatus" name="navbarStatus" class="form-check-input" type="checkbox">
						<label class="form-check-label" for="mw-navbarStatus">Show status in the navigation?</label>
						<p class="form-text">Displays a mini server status in the site navigation. Clicking it copies the server address.</p>
					</div>

					<div class="form-check form-switch mb-3">
						<input id="mw-showIcon" name="showIcon" class="form-check-input" type="checkbox">
						<label class="form-check-label" for="mw-showIcon">Show server icon?</label>
						<p class="form-text">If a server icon is found, use it instead of a green check mark to indicate the server is online.</p>
					</div>
				</div>
			</form>

			<div class="alert alert-info">
				<h5>Hello!</h5>
				<p>I'm <a href="https://github.com/yariplus">yariplus</a>, creator of this fine plugin. If you found this plugin useful, consider supporting me by making a financial contribution using one of the services below. And thanks for using my plugins!</p>
				<a class="btn btn-light border" href="https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=DQP2MAQGKT7KC" target="_blank" rel="noopener">PayPal</a>
				<a class="btn btn-light border" href="https://www.patreon.com/yariplus" target="_blank" rel="noopener">Patreon</a>
			</div>
		</div>

		<!-- IMPORT admin/partials/settings/toc.tpl -->
	</div>
</div>
