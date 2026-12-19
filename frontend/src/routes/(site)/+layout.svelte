<script>
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import '$lib/styles/hard-blocks.css';

	let { children, data } = $props();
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

<div class="hb">
	<SiteHeader user={data.session?.user} />

	<main class="main">
		{@render children()}
	</main>
</div>
