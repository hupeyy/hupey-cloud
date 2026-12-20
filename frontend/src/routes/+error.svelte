<script>
	import { page } from '$app/state';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import { errorCopy } from '$lib/pages/error-copy.js';
	import '$lib/styles/hard-blocks.css';

	const user = $derived(page.data.session?.user);
	const copy = $derived(errorCopy(page.status));
	let siteMenuOpen = $state(false);
</script>

<svelte:head>
	<title>{copy.code} {copy.title} · hupey.cloud</title>
</svelte:head>

<div class="hb err-page">
	<SiteHeader {user} bind:siteMenuOpen />

	<main class="main err-main" inert={siteMenuOpen}>
		<div class="err-wrap">
			<div class="err-code" style:--shadow="var(--{copy.shadow})" aria-hidden="true">
				{copy.code}
			</div>
			<div class="err-text">
				<h1>{copy.title}</h1>
				<p>{copy.body}</p>
				<div class="err-actions">
					<a class="btn" href="/">Back to home</a>
					{#if user}
						<a class="btn ghost" href="/account">Your account</a>
					{:else}
						<a class="btn ghost" href="/login?redirectTo={encodeURIComponent(page.url.pathname)}"
							>Sign in</a
						>
					{/if}
				</div>
			</div>
		</div>
	</main>
</div>

<style>
	.err-page {
		display: flex;
		flex-direction: column;
	}
	.err-main {
		flex: 1;
		display: flex;
		align-items: center;
	}
	.err-wrap {
		max-width: 1240px;
		width: 100%;
		margin: 0 auto;
		display: flex;
		flex-wrap: wrap;
		gap: clamp(28px, 5vw, 48px);
		align-items: center;
	}
	.err-code {
		flex: 0 0 auto;
		padding: clamp(14px, 3vw, 24px) clamp(20px, 4vw, 32px);
		border: 3px solid var(--ink);
		background: var(--ink);
		color: var(--bg);
		box-shadow: 12px 12px 0 var(--shadow);
		font: 700 clamp(72px, 20vw, 160px) / 1 var(--mono);
		letter-spacing: -0.06em;
	}
	@media (max-width: 560px) {
		.err-code {
			flex-basis: calc(100% - 12px);
			box-sizing: border-box;
			text-align: center;
		}
	}
	.err-text {
		flex: 1 1 280px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	h1 {
		margin: 0;
		font-weight: 700;
		letter-spacing: -0.03em;
		font-size: clamp(40px, 9vw, 56px);
		line-height: 1;
	}
	p {
		margin: 0;
		max-width: 46ch;
		font-size: 17px;
	}
	.err-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		padding-top: 6px;
	}
</style>
