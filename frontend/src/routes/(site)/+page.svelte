<script>
	import Logo from '$lib/components/Logo.svelte';

	let { data } = $props();
</script>

<svelte:head><title>hupey.cloud</title></svelte:head>

<section class="band">
	<div class="wrap">
		<div>
			<h1 class="h1"><Logo width={54} class="band-logo" />Take to the skies</h1>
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
