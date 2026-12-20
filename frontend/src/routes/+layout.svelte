<script>
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<!-- Fetch the fonts alongside the CSS instead of after it (faces are in app.css) -->
	<link
		rel="preload"
		href="/fonts/JetBrainsMono-Regular.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous"
	/>
	<link
		rel="preload"
		href="/fonts/Silkscreen-Regular.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous"
	/>
</svelte:head>

{@render children()}
