<div class="acp-page-container">
	<!-- IMPORT admin/partials/settings/header.tpl -->

	<div class="row m-0">
		<div id="spy-container" class="col-12 col-md-8 px-0 mb-4" tabindex="0">
			<form role="form" class="minecraft-widgets-settings" autocomplete="off">
				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">{{tx("mw:settings_server")}}</h5>

					<div class="mb-3">
						<label class="form-label" for="mw-name">{{tx("mw:settings_name")}}</label>
						<input id="mw-name" name="name" class="form-control" type="text" placeholder="A Minecraft Server">
						<p class="form-text">{{tx("mw:settings_name_help")}}</p>
					</div>

					<div class="mb-3">
						<label class="form-label" for="mw-address">{{tx("mw:settings_address")}}</label>
						<input id="mw-address" name="address" class="form-control" type="text" placeholder="play.example.com" pattern="\s*[^\s\/]*\s*" title="{{tx("mw:settings_address_invalid")}}">
						<p class="form-text">{{tx("mw:settings_address_help")}}</p>
					</div>

					<div class="mb-3">
						<label class="form-label" for="mw-queryport">{{tx("mw:settings_port")}}</label>
						<input id="mw-queryport" name="queryport" class="form-control" type="number" min="1" max="65535" placeholder="25565">
						<p class="form-text">{{tx("mw:settings_port_help")}}</p>
					</div>
				</div>

				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">{{tx("mw:settings_display")}}</h5>

					<div class="form-check form-switch mb-3">
						<input id="mw-navbarStatus" name="navbarStatus" class="form-check-input" type="checkbox">
						<label class="form-check-label" for="mw-navbarStatus">{{tx("mw:settings_navbar")}}</label>
						<p class="form-text">{{tx("mw:settings_navbar_help")}}</p>
					</div>

					<div class="form-check form-switch mb-3">
						<input id="mw-showIcon" name="showIcon" class="form-check-input" type="checkbox">
						<label class="form-check-label" for="mw-showIcon">{{tx("mw:settings_icon")}}</label>
						<p class="form-text">{{tx("mw:settings_icon_help")}}</p>
					</div>
				</div>
			</form>
		</div>

		<!-- IMPORT admin/partials/settings/toc.tpl -->
	</div>
</div>
