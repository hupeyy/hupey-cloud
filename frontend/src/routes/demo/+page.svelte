<script>
	import { features } from '$lib/demo/features.js';
</script>

<svelte:head><title>hupey.cloud demo</title></svelte:head>

<section class="band">
	<div class="wrap">
		<div>
			<h1 class="h1"><span class="mark" aria-hidden="true"></span>Take to the skies</h1>
			<p class="desc">
				A Raspberry Pi in a closet, running recipes, a gym log, two game servers and the house's
				DNS.
			</p>
		</div>
	</div>
</section>

<div class="wrap" style="margin-top: 48px">
	<h2 class="h2">Features</h2>
	<div class="ftiles">
		{#each features as f (f.id)}
			<a class="ftile" href="/demo/features/{f.id}">
				<strong>{f.label}</strong>
				<span class="muted">{f.app}</span>
				<span>{f.line}</span>
			</a>
		{/each}
	</div>
	<p class="muted">Placeholder home: kept plain so a new design can replace it.</p>
</div>
