<script>
	import { page } from '$app/state';
	import { signIn } from '@auth/sveltekit/client';

	const redirectTo = $derived(page.url.searchParams.get('redirectTo') || '/account');
	const failed = $derived(page.url.searchParams.has('error'));
</script>

<svelte:head>
	<title>Sign in · hupey.cloud</title>
</svelte:head>

<div class="login">
	<div class="intro">
		<p class="eyebrow violet">Members only</p>
		<h1 class="h1">Sign in</h1>
		<p class="lead">
			One account opens the recipes, the gym log and the game servers. It lives on auth.hupey.cloud.
		</p>
	</div>
	<div class="card panel">
		{#if failed}
			<p class="alert" role="alert">Sign-in failed. Try again.</p>
		{/if}
		<div class="after">
			<span class="label">After sign in</span>
			<code>{redirectTo}</code>
		</div>
		<button class="btn big" type="button" onclick={() => signIn('authentik', { redirectTo })}>
			Continue with hupey.cloud account
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.6"
				aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg
			>
		</button>
		<p class="invite">No account? Ask Alex for an invite.</p>
	</div>
</div>

<style>
	.login {
		max-width: 980px;
		margin: 0 auto;
		padding: 16px 0;
		display: flex;
		flex-wrap: wrap;
		gap: 40px;
		align-items: stretch;
		align-content: center;
		/* the header and the main padding take about 200 px */
		min-height: calc(100vh - 200px);
	}
	.intro,
	.card.panel {
		flex: 1 1 min(100%, 380px);
	}
	.intro {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 14px;
	}
	.intro .eyebrow {
		align-self: flex-start;
		margin: 0;
	}
	.intro .h1 {
		margin: 0;
	}
	.lead {
		margin: 0;
		max-width: 40ch;
		font-size: 17px;
	}
	.card.panel {
		gap: 20px;
		padding: 32px;
		box-shadow: 10px 10px 0 var(--fg);
	}
	.alert {
		margin: 0;
		padding: 12px 14px;
		border: 3px solid var(--fg);
		background: var(--bad);
		color: var(--ink);
		font-weight: 700;
	}
	.after {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.label {
		font: 700 12px var(--mono);
		text-transform: uppercase;
		color: var(--muted);
	}
	.after code {
		padding: 10px 12px;
		background: var(--fg);
		color: var(--bg);
		font-size: 15px;
		overflow-wrap: anywhere;
	}
	.btn.big {
		align-self: stretch;
		justify-content: center;
		gap: 10px;
		min-height: 52px;
		padding: 0 22px;
		font-size: 17px;
		box-shadow: 6px 6px 0 var(--fg);
	}
	.btn.big:active {
		transform: translate(4px, 4px);
		box-shadow: 2px 2px 0 var(--fg);
	}
	.invite {
		margin: 0;
		color: var(--muted);
		font-size: 14px;
	}
	@media (max-width: 480px) {
		.card.panel {
			padding: 22px;
		}
		.intro .h1 {
			font-size: 48px;
		}
		.btn.big {
			padding: 0 14px;
			font-size: 15px;
		}
	}
</style>
