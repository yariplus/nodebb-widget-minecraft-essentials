<div class="mw-container d-flex align-items-center gap-3">
	<div class="mw-status-icon flex-shrink-0">
		{{{ if isServerOnline }}}
			{{{ if icon }}}
			<img src="{icon}" alt="">
			{{{ else }}}
			<i class="fa fa-check-circle text-success"></i>
			{{{ end }}}
		{{{ else }}}
			<i class="fa fa-exclamation-circle text-danger"></i>
		{{{ end }}}
	</div>
	<div class="flex-grow-1 text-truncate">
		<div class="fs-5 text-truncate">{name}</div>
		<div class="text-muted text-truncate">{address}</div>
	</div>
	<div class="flex-shrink-0 text-center mw-players" title="[[mw:players_online]]" aria-label="[[mw:players_online]]">
		<div><span class="mwOnlinePlayers">{onlinePlayers}</span>/<span class="mwMaxPlayers">{maxPlayers}</span></div>
		<div class="text-muted small">[[mw:players]]</div>
	</div>
</div>
