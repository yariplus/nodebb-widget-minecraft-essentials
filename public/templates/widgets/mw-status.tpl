<div class="mw-container d-flex flex-wrap align-items-center gap-3">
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
	<div class="mw-server text-break">
		<div class="mw-name fs-5">{name}</div>
		<div class="mw-address text-muted">{address}</div>
	</div>
	<div class="flex-shrink-0 text-center mw-players" title="{txPlayersOnline}" aria-label="{txPlayersOnline}">
		<div><span class="mwOnlinePlayers">{onlinePlayers}</span>/<span class="mwMaxPlayers">{maxPlayers}</span></div>
		<div class="text-muted small">{txPlayers}</div>
	</div>
</div>
