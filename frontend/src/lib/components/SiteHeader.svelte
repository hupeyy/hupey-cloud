<script>
	import { page } from '$app/state';
	import { signOut } from '@auth/sveltekit/client';
	import { SIGNED_OUT_REDIRECT } from '$lib/signed-out.js';
	import { features } from '$lib/pages/features.js';
	import Logo from '$lib/components/Logo.svelte';
	import SiteMenu from '$lib/components/SiteMenu.svelte';

	let { user, siteMenuOpen = $bindable(false) } = $props();
	let menuOpen = $state(false);
	let menuButton = $state();
	let siteMenuButton = $state();
	let header = $state();

	const initials = $derived(
		(user?.name ?? user?.email ?? '?')
			.split(/[\s@.]+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0].toUpperCase())
			.join('')
	);
	const path = $derived(page.url.pathname);
	const onModelViewer = $derived(path === '/model-preview');
	const onFeature = $derived(path.startsWith('/features/') || onModelViewer);
	const onContainers = $derived(path === '/containers');
	const onAccount = $derived(path === '/account');
	const onLogin = $derived(path === '/login');
	const signInHref = $derived(
		onLogin ? page.url.pathname + page.url.search : `/login?redirectTo=${encodeURIComponent(path)}`
	);

	$effect(() => {
		path;
		menuOpen = false;
		siteMenuOpen = false;
	});

	function closeSiteMenu({ refocus }) {
		siteMenuOpen = false;
		if (refocus) siteMenuButton?.focus();
	}

	function onKey(e) {
		if (e.key !== 'Escape') return;
		if (siteMenuOpen) closeSiteMenu({ refocus: true });
		if (!menuOpen) return;
		menuOpen = false;
		menuButton?.focus();
	}
</script>

<svelte:window onkeydown={onKey} />

<header class="hdr has-menu" bind:this={header}>
	<a class="brand" href="/"><Logo />hupey.cloud</a>
	{#if user}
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
						{#if user.isAdmin}
							<li>
								<a
									class="mi"
									class:on={onModelViewer}
									href="/model-preview"
									aria-current={onModelViewer ? 'page' : undefined}>3D model viewer</a
								>
							</li>
						{/if}
					</ul>
				{/if}
			</div>
			{#if user.isAdmin}
				<a
					class="nb"
					class:on={onContainers}
					href="/containers"
					aria-current={onContainers ? 'page' : undefined}>Containers</a
				>
			{/if}
		</nav>
	{/if}
	<div class="who">
		{#if user}
			<a class="me" href="/account" aria-current={onAccount ? 'page' : undefined}>
				<span class="av" class:admin={user.isAdmin} aria-hidden="true">{initials}</span>
				<span class="who-name">{user.name ?? user.email}</span>
			</a>
			<button
				class="nb hdr-signout"
				type="button"
				onclick={() => signOut({ redirectTo: SIGNED_OUT_REDIRECT })}>Sign out</button
			>
		{:else}
			<a class="nb" class:on={onLogin} href={signInHref} aria-current={onLogin ? 'page' : undefined}
				>Sign in</a
			>
		{/if}
		<button
			class="nb mm-toggle"
			type="button"
			aria-label="Menu"
			aria-expanded={siteMenuOpen}
			aria-controls="site-menu-compact"
			bind:this={siteMenuButton}
			onclick={() => (siteMenuOpen = !siteMenuOpen)}
		>
			<span class="mm-bars" aria-hidden="true"><span></span><span></span><span></span></span>
		</button>
	</div>
</header>

<SiteMenu bind:open={siteMenuOpen} {user} anchor={header} {signInHref} onclose={closeSiteMenu} />
