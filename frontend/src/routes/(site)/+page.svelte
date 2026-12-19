<script>
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate, replaceState } from '$app/navigation';
	import Logo from '$lib/components/Logo.svelte';
	import { SIGNED_OUT_FLAG } from '$lib/signed-out.js';

	let { data } = $props();

	const arrivedSignedOut = !page.data.session && page.url.searchParams.has(SIGNED_OUT_FLAG);
	let dismissed = $state(false);
	let heading = $state();

	// The router starts just after the first afterNavigate callbacks; replaceState throws before then.
	afterNavigate(async ({ to }) => {
		if (!to?.url.searchParams.has(SIGNED_OUT_FLAG)) return;
		const url = new URL(to.url);
		url.searchParams.delete(SIGNED_OUT_FLAG);
		await tick();
		replaceState(url, page.state);
	});

	async function dismiss() {
		dismissed = true;
		await tick();
		heading.focus();
	}
</script>

<svelte:head><title>hupey.cloud</title></svelte:head>

{#if arrivedSignedOut && !dismissed}
	<div class="signed-out" role="status">
		<span class="msg">
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="3"
				aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg
			>
			You are signed out.
		</span>
		<button class="dismiss" type="button" aria-label="Dismiss" onclick={dismiss}>
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="3"
				aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg
			>
		</button>
	</div>
{/if}

<section class="band">
	<div class="wrap">
		<div>
			<h1 class="h1" tabindex="-1" bind:this={heading}>
				<Logo width={54} class="band-logo" />Take to the skies
			</h1>
			<p class="desc">
				A Raspberry Pi in a closet, running recipes, a gym log, two game servers and the house's
				DNS.
			</p>
			<p><a class="btn2" href="/portfolio">See my work</a></p>
		</div>
	</div>
</section>

<div class="wrap" style="margin-top: 48px">
	<h2 class="h2">Features</h2>
	{#if data.statusError}<p class="muted" role="status">{data.statusError}</p>{/if}
	<div class="ftiles">
		{#each data.tiles as f (f.id)}
			<a class="ftile" href="/features/{f.id}">
				<strong>{f.label}</strong>
				<span class="muted">{f.appName} · {f.status}</span>
				<span>{f.line}</span>
			</a>
		{/each}
	</div>
</div>

<style>
	.signed-out {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin: -40px calc(-1 * max(16px, 5vw)) 0;
		padding: 10px max(16px, 5vw);
		background: var(--ok);
		color: var(--ink);
		border-bottom: 3px solid var(--ink);
	}
	.signed-out + :global(.band) {
		margin-top: 0;
	}
	.msg {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		font-weight: 700;
	}
	.dismiss {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		border: 2px solid var(--ink);
		background: var(--bg);
		color: var(--ink);
		cursor: pointer;
	}
	.dismiss:focus-visible {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	h1:focus {
		outline: none;
	}
</style>
