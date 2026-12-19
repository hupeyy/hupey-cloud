<script>
	import { tick } from 'svelte';
	import { fade, slide } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { signOut } from '@auth/sveltekit/client';
	import { SIGNED_OUT_REDIRECT } from '$lib/signed-out.js';
	import { features } from '$lib/pages/features.js';

	let { open = $bindable(false), user, anchor, signInHref, onclose } = $props();
	let featuresOpen = $state(false);
	let nav = $state();
	let top = $state(0);

	const compact = new MediaQuery('max-width: 900px');
	const path = $derived(page.url.pathname);
	const duration = (ms) => (prefersReducedMotion.current ? 0 : ms);

	function place() {
		if (open) top = Math.max(0, anchor?.getBoundingClientRect().bottom ?? 0);
	}

	$effect.pre(place);

	$effect(() => {
		if (!open) {
			featuresOpen = false;
			return;
		}
		tick().then(() => nav?.querySelector('a, button')?.focus());
	});

	$effect(() => {
		if (!compact.current) open = false;
	});
</script>

<svelte:window onscroll={place} onresize={place} />

{#snippet item(href, label, current = path === href)}
	<li>
		<a
			class="mi"
			class:on={current}
			{href}
			aria-current={current ? 'page' : undefined}
			onclick={(e) => {
				if (current) e.preventDefault();
				onclose({ refocus: current });
			}}>{label}</a
		>
	</li>
{/snippet}

{#if open}
	<!-- Tapping outside the menu closes it; Escape does the same for the keyboard. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="mm-backdrop"
		style:top="{top}px"
		aria-hidden="true"
		onclick={() => onclose({ refocus: true })}
		transition:fade={{ duration: duration(200) }}
	></div>
	<div class="mm" style:top="{top}px" transition:slide={{ duration: duration(220) }}>
		<nav id="site-menu-compact" aria-label="Menu" bind:this={nav}>
			<ul>
				{@render item('/', 'Home')}
				{@render item('/portfolio', 'Portfolio')}
				{#if user}
					<li>
						<button
							class="mi"
							class:on={path.startsWith('/features/') || path === '/model-preview'}
							type="button"
							aria-expanded={featuresOpen}
							aria-controls="mm-features"
							onclick={() => (featuresOpen = !featuresOpen)}
						>
							Features
							<svg
								class="chev"
								class:up={featuresOpen}
								width="14"
								height="14"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.6"
								aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg
							>
						</button>
						{#if featuresOpen}
							<ul id="mm-features" class="sub" transition:slide={{ duration: duration(180) }}>
								{#each features as f (f.id)}
									{@render item(`/features/${f.id}`, f.label)}
								{/each}
								{#if user.isAdmin}
									{@render item('/model-preview', '3D model viewer')}
								{/if}
							</ul>
						{/if}
					</li>
					{#if user.isAdmin}
						{@render item('/containers', 'Containers')}
					{/if}
					{@render item('/account', 'Account')}
					<li>
						<button
							class="mi"
							type="button"
							onclick={() => signOut({ redirectTo: SIGNED_OUT_REDIRECT })}>Sign out</button
						>
					</li>
				{:else}
					{@render item(signInHref, 'Sign in', path === '/login')}
				{/if}
			</ul>
		</nav>
	</div>
{/if}

<style>
	.mm-backdrop {
		position: fixed;
		inset: 0;
		z-index: 20;
		background: color-mix(in srgb, var(--fg) 55%, transparent);
	}
	.mm {
		position: fixed;
		left: 0;
		right: 0;
		z-index: 30;
		max-height: calc(100dvh - 16px);
		overflow-y: auto;
	}
	nav {
		background: var(--bg);
		border-bottom: 3px solid var(--fg);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.mi {
		width: 100%;
		padding-inline: max(16px, 5vw);
		background: transparent;
		border-width: 0 0 2px;
		font: inherit;
		font-weight: 700;
		text-align: left;
		cursor: pointer;
	}
	.mi:focus-visible {
		outline-offset: -3px;
	}
	nav > ul > li:last-child > .mi {
		border-bottom: 0;
	}
	.sub {
		border-bottom: 2px solid var(--fg);
	}
	.sub .mi {
		padding-left: calc(max(16px, 5vw) + 20px);
		font-weight: 400;
	}
	.chev {
		margin-left: auto;
		transition: transform 180ms ease-out;
	}
	.chev.up {
		transform: rotate(180deg);
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
