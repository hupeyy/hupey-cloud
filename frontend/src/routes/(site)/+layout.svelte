<script>
	import { page } from '$app/state';
	import { signOut } from '@auth/sveltekit/client';
	import { features } from '$lib/pages/features.js';
	import '$lib/styles/hard-blocks.css';

	let { children, data } = $props();
	let menuOpen = $state(false);
	let menuButton = $state();

	const user = $derived(data.session?.user);
	const initials = $derived(
		(user?.name ?? user?.email ?? '?')
			.split(/[\s@.]+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0].toUpperCase())
			.join('')
	);
	const path = $derived(page.url.pathname);
	const onFeature = $derived(path.startsWith('/features/'));
	const onContainers = $derived(path === '/containers');

	$effect(() => {
		path;
		menuOpen = false;
	});

	function onKey(e) {
		if (e.key !== 'Escape' || !menuOpen) return;
		menuOpen = false;
		menuButton?.focus();
	}
</script>

<svelte:head>
	<link
		rel="preload"
		href="/fonts/SpaceGrotesk-Variable.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous"
	/>
</svelte:head>

<svelte:window onkeydown={onKey} />

<div class="hb">
	<header class="hdr">
		<a class="brand" href="/"><span class="mark" aria-hidden="true"></span>hupey.cloud</a>
		<nav class="nav" aria-label="Main">
			<div class="menu-wrap">
				<button
					class="nb"
					class:on={menuOpen || onFeature}
					aria-expanded={menuOpen}
					aria-controls="features-menu"
					bind:this={menuButton}
					onclick={() => (menuOpen = !menuOpen)}
				>
					Features
					<svg
						width="14"
						height="14"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.6"
						aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg
					>
				</button>
				{#if menuOpen}
					<ul id="features-menu" class="menu">
						{#each features as f (f.id)}
							{@const current = path === `/features/${f.id}`}
							<li>
								<a
									class="mi"
									class:on={current}
									href="/features/{f.id}"
									aria-current={current ? 'page' : undefined}>{f.label}</a
								>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			{#if user?.isAdmin}
				<a
					class="nb"
					class:on={onContainers}
					href="/containers"
					aria-current={onContainers ? 'page' : undefined}>Containers</a
				>
			{/if}
		</nav>
		<div class="who">
			{#if user}
				<span class="av" class:admin={user.isAdmin} aria-hidden="true">{initials}</span>
				<span class="who-name">{user.name ?? user.email}</span>
				<button class="nb sm" type="button" onclick={() => signOut({ redirectTo: '/' })}
					>Sign out</button
				>
			{:else}
				<a class="nb sm" href="/login?redirectTo={encodeURIComponent(path)}">Sign in</a>
			{/if}
		</div>
	</header>

	<main class="main">
		{@render children()}
	</main>
</div>
