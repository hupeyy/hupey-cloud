<script>
	import { signOut } from '@auth/sveltekit/client';
	import { features } from '$lib/pages/features.js';
	import { initialsOf } from '$lib/initials.js';
	import { SIGNED_OUT_REDIRECT } from '$lib/signed-out.js';

	let { data } = $props();
	const user = $derived(data.session.user);
	const firstName = $derived(user.name?.split(/\s+/)[0] || 'there');
	const authHost = $derived(new URL(data.authOrigin).host);

	const TILE_NOTE = { minecraft: 'Java server', terraria: 'Dedicated server' };
	const appTile = (f) => ({
		href: `/features/${f.id}`,
		label: f.label,
		note: TILE_NOTE[f.id] ?? f.appName
	});
	const tiles = $derived([
		appTile(features[0]),
		{ href: '/recipes/import', label: 'Import a recipe', note: 'from a caption' },
		...features.slice(1).map(appTile)
	]);
</script>

<svelte:head><title>Account · hupey.cloud</title></svelte:head>

<div class="acct">
	<section class="acct-me">
		<div class="acct-hi">
			<span class="acct-av" aria-hidden="true">{initialsOf(user)}</span>
			<div>
				<p class="eyebrow bad">Your account</p>
				<h1 class="h1">Hi, {firstName}</h1>
			</div>
		</div>

		<dl class="acct-rows">
			<div class="acct-row">
				<dt>Email</dt>
				<dd class="acct-val">{user.email}</dd>
			</div>
			<div class="acct-row">
				<dt>Role</dt>
				<dd class="acct-val"><span class="acct-role">{user.isAdmin ? 'Admin' : 'Member'}</span></dd>
			</div>
			<div class="acct-row">
				<dt>Signed in with</dt>
				<dd class="acct-val">{authHost}</dd>
			</div>
		</dl>

		<div class="acct-acts">
			<a class="btn" href="{data.authOrigin}/if/user/" target="_blank" rel="noopener noreferrer">
				Manage account
				<span class="sr-only">(opens in a new tab)</span>
				<svg
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.6"
					aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg
				>
			</a>
			<button
				class="btn2"
				type="button"
				onclick={() => signOut({ redirectTo: SIGNED_OUT_REDIRECT })}>Sign out</button
			>
		</div>
		<p class="muted">
			Name, password and passkeys live in Authentik. Manage account opens it in a new tab.
		</p>
	</section>

	<section class="acct-jump" aria-labelledby="jump">
		<h2 class="h2" id="jump">Jump back in</h2>
		{#each tiles as t (t.href)}
			<a class="acct-tile" href={t.href}>{t.label} <span>{t.note}</span></a>
		{/each}
	</section>
</div>

<style>
	.acct {
		max-width: 1240px;
		margin: 8px auto 0;
		display: flex;
		flex-wrap: wrap;
		gap: 40px;
	}
	.acct-me {
		flex: 1 1 460px;
		display: flex;
		flex-direction: column;
		gap: 24px;
		min-width: 0;
	}
	.acct-jump {
		flex: 1 1 340px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.acct-hi {
		display: flex;
		align-items: center;
		gap: 24px;
	}
	.acct-hi .h1 {
		margin: 0;
		font-size: clamp(40px, 9vw, 56px);
		overflow-wrap: anywhere;
	}
	.acct-av {
		flex: none;
		display: grid;
		place-items: center;
		width: 112px;
		height: 112px;
		background: var(--violet);
		color: var(--ink);
		border: 3px solid var(--fg);
		box-shadow: 8px 8px 0 var(--fg);
		font: 700 40px var(--mono);
	}
	.acct-rows {
		margin: 0;
		border-top: 3px solid var(--fg);
	}
	.acct-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		padding: 12px 0;
		border-bottom: 2px solid var(--fg);
	}
	.acct-row dt {
		color: var(--muted);
		font: 700 12px var(--mono);
		text-transform: uppercase;
	}
	.acct-row dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
		text-align: right;
	}
	.acct-role {
		padding: 0 8px;
		border: 2px solid var(--fg);
		background: var(--warn);
		color: var(--ink);
		font: 700 12px var(--mono);
		text-transform: uppercase;
	}
	.acct-acts {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}
	.acct-acts .btn {
		align-self: auto;
	}
	.acct-me .muted {
		margin: 0;
	}
	.acct-tile {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 0 16px;
		border: 3px solid var(--fg);
		box-shadow: 5px 5px 0 var(--fg);
		background: var(--bg);
		color: var(--fg);
		font-weight: 700;
		text-decoration: none;
	}
	.acct-tile:hover {
		opacity: 0.8;
	}
	.acct-tile span {
		color: var(--muted);
		font: 400 12px var(--mono);
	}
	@media (max-width: 480px) {
		.acct-av {
			width: 72px;
			height: 72px;
			font-size: 26px;
			box-shadow: 5px 5px 0 var(--fg);
		}
	}
</style>
