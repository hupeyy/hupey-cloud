<script>
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { afterNavigate, replaceState } from '$app/navigation';
	import {
		KNOWN_MODELS,
		LIMITS,
		isSameSiteModelPath,
		readSettings,
		settingsQuery
	} from '$lib/pages/model-preview.js';
	import { sitePreviewImageName } from '$lib/preview-file-name.js';

	const initial = readSettings(page.url.searchParams);
	let modelText = $state(initial.model);
	let model = $state(initial.model);
	let rot = $state(initial.rot);
	let y = $state(initial.y);
	let scale = $state(initial.scale);
	let status = $state('');
	let stage = $state();
	let Canvas = $state();
	let Model = $state();
	let canReplaceState = $state(false);
	let loadedModel = $state('');
	let failedModel = $state('');

	const modelReady = $derived(loadedModel === model);
	const modelOk = $derived(isSameSiteModelPath(modelText));
	const loadFailure = $derived(`Could not load ${model}.`);
	const fileName = $derived(sitePreviewImageName(model));
	const query = $derived(settingsQuery({ model, rot, y, scale }));

	onMount(() => {
		Promise.all([import('@threlte/core'), import('$lib/components/Model.svelte')])
			.then(([threlte, m]) => {
				Canvas = threlte.Canvas;
				Model = m.default;
			})
			.catch(() => (status = 'Could not load the 3D viewer. Reload the page.'));
	});

	function useModel(path) {
		model = path;
		loadedModel = '';
		failedModel = '';
		status = '';
	}

	afterNavigate(({ to }) => {
		canReplaceState = true;
		const next = readSettings(to.url.searchParams);
		if (next.model !== model) useModel(next.model);
		modelText = next.model;
		({ rot, y, scale } = next);
	});

	// Safari throws after ~100 replaceState calls in 30 s; a slider drag makes one per step
	$effect(() => {
		if (!canReplaceState) return;
		const next = `?${query}`;
		const timer = setTimeout(() => location.search !== next && replaceState(next, {}), 250);
		return () => clearTimeout(timer);
	});

	function onModelInput() {
		if (modelOk && modelText !== model) useModel(modelText);
	}

	function onModelError(path) {
		failedModel = path;
		if (path === model) status = loadFailure;
	}

	function downloadPng() {
		const canvas = stage?.querySelector('canvas');
		if (failedModel === model) {
			status = loadFailure;
			return;
		}
		if (!canvas || !modelReady) {
			status = 'The model has not loaded yet. Try again in a moment.';
			return;
		}
		canvas.toBlob((blob) => {
			if (!blob) {
				status = 'Could not make the PNG. Try again once the model shows.';
				return;
			}
			const link = document.createElement('a');
			link.download = fileName;
			link.href = URL.createObjectURL(blob);
			link.click();
			setTimeout(() => URL.revokeObjectURL(link.href), 1000);
			status = `Saved ${fileName}.`;
		}, 'image/png');
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(`${location.origin}${location.pathname}?${query}`);
			status = 'Link copied.';
		} catch {
			status = 'Could not copy. The link is in the address bar.';
		}
	}
</script>

<svelte:head>
	<title>3D model viewer · hupey.cloud</title>
</svelte:head>

<div class="wrap">
	<div>
		<p class="eyebrow warn">Admin tool</p>
		<h1 class="h1 title">3D model viewer</h1>
	</div>

	<div class="tool">
		<div class="stage" role="img" aria-label="Model render" bind:this={stage}>
			{#if Canvas && Model}
				<Canvas rendererParameters={{ preserveDrawingBuffer: true, antialias: true, alpha: true }}>
					<!-- keyed each, not #key: onload must name the model it loaded, or a late one marks the next model ready -->
					{#each [model] as path (path)}
						<Model
							modelURL={path}
							{scale}
							position={[0, y, 0]}
							rotationY={(rot * Math.PI) / 180}
							onload={() => (loadedModel = path)}
							onerror={() => onModelError(path)}
						/>
					{/each}
				</Canvas>
			{:else}
				<span class="lbl muted">Loading 3D viewer…</span>
			{/if}
		</div>

		<form class="panel" onsubmit={(e) => e.preventDefault()}>
			<div class="field">
				<label class="lbl" for="mp-model">Model</label>
				<input
					class="in"
					id="mp-model"
					type="text"
					list="mp-models"
					spellcheck="false"
					autocomplete="off"
					bind:value={modelText}
					oninput={onModelInput}
					aria-invalid={!modelOk}
					aria-describedby="mp-model-hint"
				/>
				<datalist id="mp-models">
					{#each KNOWN_MODELS as path (path)}<option value={path}></option>{/each}
				</datalist>
				<p id="mp-model-hint" class="hint" class:bad={!modelOk}>
					{modelOk
						? 'A .gltf or .glb file under /models/.'
						: 'Use a .gltf or .glb file under /models/.'}
				</p>
			</div>
			<div class="field">
				<label class="lbl" for="mp-rot">Rotation · {rot}°</label>
				<input id="mp-rot" type="range" {...LIMITS.rot} bind:value={rot} />
			</div>
			<div class="field">
				<label class="lbl" for="mp-y">Vertical position · {y.toFixed(1)}</label>
				<input id="mp-y" type="range" {...LIMITS.y} bind:value={y} />
			</div>
			<div class="field">
				<label class="lbl" for="mp-scale">Size · {scale.toFixed(1)}</label>
				<input id="mp-scale" type="range" {...LIMITS.scale} bind:value={scale} />
			</div>
			<button type="button" class="btn" onclick={downloadPng}>Download PNG</button>
			<button type="button" class="btn ghost" onclick={copyLink}>Copy link with settings</button>
			<p class="hint" role="status">{status}</p>
			<p class="hint">
				Put <code>{fileName}</code> in <code>static/images/previews/</code> to use it as the phone preview.
			</p>
		</form>
	</div>
</div>

<style>
	.title {
		font-size: 48px;
	}
	.tool {
		display: flex;
		flex-wrap: wrap;
		gap: 28px;
		align-items: flex-start;
	}
	.stage {
		flex: 2 1 560px;
		min-width: 0;
		aspect-ratio: 4 / 3;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 3px solid var(--fg);
		box-shadow: 8px 8px 0 var(--fg);
		background: repeating-conic-gradient(#f2f2f2 0 25%, var(--bg) 0 50%) 0 0 / 24px 24px;
	}
	.stage :global(canvas) {
		display: block;
	}
	.panel {
		flex: 1 1 300px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 22px;
		border: 3px solid var(--fg);
	}
	.panel .btn {
		align-self: stretch;
		justify-content: center;
		min-height: 48px;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.field .in {
		width: 100%;
		min-height: 48px;
	}
	.field .in[aria-invalid='true'] {
		border-color: var(--bad);
	}
	input[type='range'] {
		width: 100%;
		min-height: 44px;
		margin: 0;
		accent-color: var(--fg);
	}
	.hint {
		margin: 0;
		font-size: 14px;
		color: var(--muted);
		overflow-wrap: anywhere;
	}
	.hint.bad {
		color: #b00000;
		font-weight: 700;
	}
	@media (max-width: 600px) {
		.title {
			font-size: 36px;
		}
		.panel {
			padding: 16px;
		}
	}
</style>
