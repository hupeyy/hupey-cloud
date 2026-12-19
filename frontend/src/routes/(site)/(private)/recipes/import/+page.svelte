<script>
	import { enhance } from '$app/forms';
	import { parseCaption } from '$lib/recipe-caption.js';

	let { data } = $props();

	let url = $state('');
	let post = $state(null); // { url, title, caption, author, thumbnail }
	let text = $state('');
	let name = $state('');
	let saved = $state(null); // { name, link }
	let error = $state('');
	let busy = $state(false);

	const recipe = $derived(parseCaption(text));
	const step = $derived(saved ? 2 : post ? 1 : 0);
	const STEPS = ['1 · Link', '2 · Check caption', '3 · Saved'];

	function reset() {
		post = null;
		saved = null;
		text = name = url = error = '';
	}

	const submit =
		() =>
		async ({ result, update }) => {
			busy = false;
			error = result.type === 'failure' ? (result.data?.error ?? 'Something went wrong.') : '';
			if (result.type === 'success' && result.data?.post) {
				post = result.data.post;
				text = result.data.text;
				name = parseCaption(text).name;
			}
			if (result.type === 'success' && result.data?.saved) saved = result.data.saved;
			await update({ reset: false });
		};

	const enhanced = () => {
		busy = true;
		return submit();
	};
</script>

<svelte:head>
	<title>Import recipe · hupey.cloud</title>
</svelte:head>

<div class="ri">
	<div>
		<p class="ri-back"><a href="https://recipes.hupey.cloud">&lt; Recipes</a></p>
		<h1 class="h1">Import a recipe</h1>
		<p class="ri-intro">
			Paste an Instagram or TikTok post. We read the caption, you fix it up, and it lands in Mealie.
		</p>
	</div>

	{#if data.mealie.state !== 'linked'}
		<section class="ri-card">
			<p class="ri-tag">Locked</p>
			{#if data.mealie.state === 'unlinked'}
				<h2 class="ri-h2">Import locked until you sign in to Mealie</h2>
				<p>
					Your recipes are saved to your own Mealie account. Mealie makes it the first time you sign
					in there with your hupey.cloud login.
				</p>
			{:else}
				<h2 class="ri-h2">Import is paused</h2>
				<p>We could not check your Mealie account. Try again in a moment.</p>
			{/if}
			<div class="ri-acts">
				{#if data.mealie.state === 'unlinked'}
					<a class="btn" href={data.mealie.signInUrl}>Sign in to Mealie</a>
				{:else}
					<a class="btn" href="/recipes/import" data-sveltekit-reload>Try again</a>
				{/if}
			</div>
		</section>
	{:else}
		<ol class="ri-steps" aria-label="Steps">
			{#each STEPS as label, i (label)}
				<li
					class="ri-step"
					class:on={i === step}
					class:done={i < step}
					aria-current={i === step ? 'step' : undefined}
				>
					{label}
				</li>
			{/each}
		</ol>

		{#if error}
			<p class="ri-error" role="alert">{error}</p>
		{/if}

		{#if saved}
			<section class="ri-card">
				<p class="ri-tag">Saved</p>
				<h2 class="ri-h2">{saved.name} is in Mealie</h2>
				<div class="ri-acts">
					<a class="btn" href={saved.link} target="_blank" rel="noopener noreferrer">
						Open in Mealie<span class="sr-only">(opens in a new tab)</span>
						<svg
							width="18"
							height="18"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.6"
							aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" /></svg
						>
					</a>
					<button type="button" class="btn ghost" onclick={reset}>Import another</button>
				</div>
			</section>
		{:else if !post}
			<form method="POST" action="?/fetch" use:enhance={enhanced} class="ri-card">
				<label class="lbl" for="url">Post link</label>
				<input
					class="in"
					id="url"
					name="url"
					type="url"
					required
					bind:value={url}
					placeholder="https://www.instagram.com/p/..."
				/>
				<button class="btn" disabled={busy}>{busy ? 'Reading post…' : 'Fetch caption'}</button>
				<p class="muted">Works with public posts and reels.</p>
			</form>
		{:else}
			<form method="POST" action="?/save" use:enhance={enhanced} class="ri-edit">
				<input type="hidden" name="url" value={post.url} />
				<input type="hidden" name="thumbnail" value={post.thumbnail ?? ''} />

				<div class="ri-source">
					<div class="ri-post">
						{#if post.thumbnail}
							<img src={post.thumbnail} alt="" referrerpolicy="no-referrer" />
						{/if}
						<div>
							{#if post.author}<p class="ri-author">{post.author}</p>{/if}
							<a href={post.url}>{post.url}</a>
						</div>
					</div>
					<label class="lbl" for="name">Name</label>
					<input class="in" id="name" name="name" required bind:value={name} />
					<label class="lbl" for="cap">Caption</label>
					<textarea class="ri-ta" id="cap" name="text" bind:value={text}></textarea>
					<p class="muted">
						Edit freely. One ingredient or step per line. The preview updates as you type.
					</p>
				</div>

				<section class="ri-preview" aria-label="Preview">
					<p class="ri-bar">Preview · what Mealie gets</p>
					<div class="ri-body" aria-live="polite">
						<h2 class="ri-h2">{name || recipe.name || 'Untitled'}</h2>
						{#if recipe.description}<p class="ri-desc">{recipe.description}</p>{/if}

						<div>
							<p class="lbl">Ingredients · {recipe.ingredients.length}</p>
							{#if recipe.ingredients.length}
								<ul class="ri-list">
									{#each recipe.ingredients as item, i (i)}
										{#if item.title}<li class="ri-sec">{item.title}</li>{/if}
										<li>{item.note}</li>
									{/each}
								</ul>
							{:else}
								<p class="muted">None found.</p>
							{/if}
						</div>

						<div>
							<p class="lbl">Steps · {recipe.steps.length}</p>
							{#if recipe.steps.length}
								<ol class="ri-list ri-num">
									{#each recipe.steps as item, i (i)}
										{#if item.title}<li class="ri-sec">{item.title}</li>{/if}
										<li><span class="ri-n">{i + 1}.</span>{item.text}</li>
									{/each}
								</ol>
							{:else}
								<p class="muted">None in the caption. You can add them in Mealie afterwards.</p>
							{/if}
						</div>

						{#if recipe.notes.length}
							<div>
								<p class="lbl">Notes</p>
								<ul class="ri-list">
									{#each recipe.notes as note, i (i)}
										<li><strong>{note.title}:</strong> {note.text}</li>
									{/each}
								</ul>
							</div>
						{/if}

						<div class="ri-acts">
							<button
								class="btn"
								disabled={busy || (!recipe.ingredients.length && !recipe.steps.length)}
							>
								{busy ? 'Saving…' : 'Save to Mealie'}
							</button>
							<button type="button" class="btn ghost" onclick={reset}>Start over</button>
						</div>
					</div>
				</section>
			</form>
		{/if}
	{/if}
</div>

<style>
	.ri {
		max-width: 1240px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}
	.ri .h1 {
		font-size: clamp(40px, 8vw, 56px);
	}
	.ri-back {
		margin: 0 0 8px;
		font: 700 13px var(--mono);
	}
	.ri-intro {
		margin: 0;
		max-width: 60ch;
	}
	.ri-steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}
	.ri-step {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 14px;
		border: 3px solid var(--fg);
		background: var(--bg);
		font: 700 14px var(--mono);
	}
	.ri-step.done {
		background: var(--ok);
	}
	.ri-step.on {
		background: var(--fg);
		color: var(--bg);
	}
	.ri-error {
		max-width: 720px;
		margin: 0;
		padding: 10px 12px;
		border: 3px solid var(--fg);
		background: var(--bad);
		font-weight: 700;
	}
	.ri-card {
		max-width: 720px;
		box-sizing: border-box;
		border: 3px solid var(--fg);
		box-shadow: 8px 8px 0 var(--fg);
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.ri-card .muted {
		margin: 0;
	}
	.ri-tag {
		align-self: flex-start;
		margin: 0;
		padding: 2px 8px;
		background: var(--ok);
		border: 2px solid var(--fg);
		font: 700 12px var(--mono);
		text-transform: uppercase;
	}
	.ri-h2 {
		margin: 0;
		font-size: 28px;
		line-height: 1.1;
		font-weight: 700;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	.ri-card .ri-h2 {
		font-size: 32px;
	}
	.ri-acts {
		display: flex;
		flex-wrap: wrap;
		gap: 14px;
		padding-top: 6px;
	}
	.ri-acts .btn {
		align-self: auto;
	}
	.ri-edit {
		display: flex;
		flex-wrap: wrap;
		gap: 28px;
		align-items: flex-start;
	}
	.ri-source {
		flex: 1 1 440px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.ri-source .muted {
		margin: 0;
	}
	.ri-post {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
		font: 13px var(--mono);
	}
	.ri-post > div {
		min-width: 0;
	}
	.ri-post img {
		width: 56px;
		height: 56px;
		object-fit: cover;
		border: 3px solid var(--fg);
	}
	.ri-post p,
	.ri-post a {
		display: block;
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.ri-author {
		font-weight: 700;
	}
	.ri-ta {
		width: 100%;
		box-sizing: border-box;
		min-height: 380px;
		padding: 12px;
		border: 3px solid var(--fg);
		background: var(--bg);
		color: var(--fg);
		font: 14px/1.6 var(--mono);
		resize: vertical;
	}
	.ri-ta:focus-visible {
		outline: 3px solid var(--focus);
		outline-offset: 2px;
	}
	.ri-preview {
		flex: 1 1 400px;
		min-width: 0;
		border: 3px solid var(--fg);
		box-shadow: 8px 8px 0 var(--fg);
	}
	.ri-bar {
		margin: 0;
		padding: 10px 16px;
		background: var(--ok);
		font: 700 12px var(--mono);
		text-transform: uppercase;
	}
	.ri-body {
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.ri-body .lbl {
		margin: 0 0 6px;
	}
	.ri-body .muted,
	.ri-desc {
		margin: 0;
	}
	.ri-list {
		margin: 0;
		padding-left: 20px;
	}
	.ri-num {
		list-style: none;
		padding-left: 0;
	}
	.ri-n {
		display: inline-block;
		min-width: 1.6em;
		font-family: var(--mono);
	}
	.ri-sec {
		list-style: none;
		margin: 8px 0 2px -20px;
		font-weight: 700;
	}
	.ri-num .ri-sec {
		margin-left: 0;
	}
	@media (max-width: 720px) {
		.ri-card {
			padding: 20px;
		}
	}
</style>
