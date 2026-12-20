<script>
	let { data } = $props();
	const f = $derived(data.feature);
	const up = $derived(f.status === 'Running');

	let copyResult = $state(null);
	let clearCopyResult;
	async function copy(value) {
		const done = await navigator.clipboard?.writeText(value).then(
			() => 'Copied',
			() => 'Copy failed'
		);
		copyResult = { value, label: done ?? 'Copy failed' };
		clearTimeout(clearCopyResult);
		clearCopyResult = setTimeout(() => (copyResult = null), 1500);
	}
</script>

<svelte:head><title>{f.label} · hupey.cloud</title></svelte:head>

<div class="wrap">
	<section class="hero">
		<div>
			<p class="eyebrow">Feature · runs on {f.appName}</p>
			<h1 class="h1">{f.label}</h1>
			<p class="desc">{f.description}</p>
			{#if data.statusError}<p class="muted" role="status">{data.statusError}</p>{/if}
		</div>
		<div class="hero-r">
			<span class="pill" class:wait={!up}>
				<span class="sq" class:wait={!up} aria-hidden="true"></span>{f.status}
			</span>
			{#if f.appUrl}
				<a class="btn2" href={f.appUrl} rel="noopener">Open {f.appName}</a>
			{/if}
		</div>
	</section>

	{#if f.tools.length}
		<div class="hero">
			<h2 class="h2">Tools</h2>
			<span class="muted">{f.tools.length} {f.tools.length === 1 ? 'tool' : 'tools'}</span>
		</div>

		<div class="grid">
			{#each f.tools as tool (tool.title)}
				<article class="card">
					<div class="card-top">
						<h3>{tool.title}</h3>
						{#if tool.admin}<span class="badge">Admins only</span>{/if}
						{#if tool.locked}
							<span class="badge locked"
								><svg
									class="lock-icon"
									viewBox="0 0 24 24"
									width="12"
									height="12"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									aria-hidden="true"
									><rect x="5" y="11" width="14" height="10" rx="1" /><path
										d="M8 11V7a4 4 0 0 1 8 0v4"
									/></svg
								>Locked</span
							>
						{/if}
					</div>
					<p class="ct">{tool.text}</p>

					{#if tool.kind === 'list'}
						{#if tool.error}
							<p class="note" role="status">{tool.error}</p>
						{:else if tool.rows.length === 0}
							<p class="muted">{tool.empty}</p>
						{:else}
							<ul class="list">
								{#each tool.rows as [k, v], i (i)}
									<li><span>{k}</span><span>{v}</span></li>
								{/each}
							</ul>
						{/if}
					{:else if tool.kind === 'copy'}
						<div class="copy">
							<code>{tool.value}</code>
							<button class="btn2" onclick={() => copy(tool.value)}
								>{copyResult?.value === tool.value ? copyResult.label : 'Copy'}</button
							>
						</div>
					{:else if tool.kind === 'link'}
						<a class="btn" href={tool.href}>{tool.action}</a>
					{/if}
				</article>
			{/each}
		</div>
	{/if}
</div>

<style>
	.badge.locked {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}
</style>
