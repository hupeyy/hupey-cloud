<script>
	import { page } from '$app/state';
	import { signOut } from '@auth/sveltekit/client';
	import { features } from '$lib/demo/features.js';
	import '$lib/styles/hard-blocks.css';

	let { children, data } = $props();
	let menuOpen = $state(false);
	let menuButton = $state();

	const path = $derived(page.url.pathname);
	const onFeature = $derived(path.startsWith('/demo/features/'));
	const onContainers = $derived(path === '/demo/containers');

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
	<form class="proto" method="POST" action="/demo/role">
		<strong class="tag">Prototype</strong>
		<span>View as</span>
		<input type="hidden" name="back" value={path} />
		<div class="seg-group" role="group" aria-label="View as">
			<button class="seg" name="role" value="user" aria-pressed={!data.isAdmin}>User</button>
			<button class="seg" name="role" value="admin" aria-pressed={data.isAdmin}>Admin</button>
		</div>
		<span class="proto-note"
			>Sample data only. Sign-in is Authentik; the role comes from the admin group.</span
		>
	</form>

	<header class="hdr">
		<a class="brand" href="/demo"><span class="mark" aria-hidden="true"></span>hupey.cloud</a>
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
							{@const current = path === `/demo/features/${f.id}`}
							<li>
								<a
									class="mi"
									class:on={current}
									href="/demo/features/{f.id}"
									aria-current={current ? 'page' : undefined}>{f.label}</a
								>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
			<a
				class="nb"
				class:on={onContainers}
				href="/demo/containers"
				aria-current={onContainers ? 'page' : undefined}>Containers</a
			>
		</nav>
		<div class="who">
			<span class="av" class:admin={data.isAdmin} aria-hidden="true"
				>{data.isAdmin ? 'SA' : 'SU'}</span
			>
			<span class="who-name">{data.isAdmin ? 'Sample admin' : 'Sample user'}</span>
			<button class="nb sm" type="button" onclick={() => signOut({ redirectTo: '/' })}
				>Sign out</button
			>
		</div>
	</header>

	<main class="main">
		{@render children()}
	</main>
</div>
