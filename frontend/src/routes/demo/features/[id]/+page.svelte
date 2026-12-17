<script>
	let { data } = $props();
	const f = $derived(data.feature);

	// Sample results by tool title; the demo writes nothing.
	let results = $state({});
	let copied = $state(null);

	function run(tool, e) {
		e?.preventDefault();
		results[tool.title] = tool.done;
	}

	async function copy(value) {
		await navigator.clipboard?.writeText(value).catch(() => {});
		copied = value;
		setTimeout(() => (copied = null), 1500);
	}
</script>

<svelte:head><title>{f.label} · hupey.cloud demo</title></svelte:head>

<div class="wrap">
	<section class="hero">
		<div>
			<p class="eyebrow">Feature · runs on {f.app}</p>
			<h1 class="h1">{f.label}</h1>
			<p class="desc">{f.description}</p>
		</div>
		<div class="hero-r">
			<span class="pill" class:wait={f.status !== 'Running'}>
				<span class="sq" class:wait={f.status !== 'Running'} aria-hidden="true"></span>{f.status}
			</span>
			{#if f.appUrl}
				<a class="btn2" href={f.appUrl} rel="noopener">Open {f.app}</a>
			{/if}
		</div>
	</section>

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
				</div>
				<p class="ct">{tool.text}</p>

				{#if tool.kind === 'form'}
					{@const id = `${f.id}-${tool.title.replace(/\W+/g, '-').toLowerCase()}`}
					<form
						class="card"
						style="padding: 0; border: 0; box-shadow: none"
						onsubmit={(e) => run(tool, e)}
					>
						<label class="lbl" for={id}>{tool.field.label}</label>
						<input
							class="in"
							{id}
							type={tool.field.type}
							placeholder={tool.field.placeholder}
							required
						/>
						<button class="btn">{tool.action}</button>
					</form>
				{:else if tool.kind === 'list'}
					<ul class="list">
						{#each tool.rows as [k, v] (k + v)}
							<li><span>{k}</span><span>{v}</span></li>
						{/each}
					</ul>
				{:else if tool.kind === 'copy'}
					<div class="copy">
						<code>{tool.value}</code>
						<button class="btn2" onclick={() => copy(tool.value)}
							>{copied === tool.value ? 'Copied' : 'Copy'}</button
						>
					</div>
				{:else if tool.kind === 'bars'}
					<div class="bars">
						{#each tool.bars as [day, min] (day)}
							<div class="bar">
								<span>{day}</span>
								<span class="bar-track"
									><span class="bar-fill" style="width: {Math.min(100, (min / 90) * 100)}%"
									></span></span
								>
								<span>{min} min</span>
							</div>
						{/each}
					</div>
				{:else if tool.kind === 'button'}
					<button class="btn" onclick={() => run(tool)}>{tool.action}</button>
				{/if}

				{#if results[tool.title]}
					<p class="note" role="status">{results[tool.title]}</p>
				{/if}
			</article>
		{/each}

		{#if data.isAdmin}
			<div class="card next">
				<strong>Room for the next tool</strong>
				<span
					>Add a tool to this feature in one entry of the feature list. It shows up here as a card.</span
				>
			</div>
		{/if}
	</div>
</div>
