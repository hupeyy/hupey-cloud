<script>
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { containerSummary, uptime } from '$lib/pages/containers.js';

	let { data } = $props();

	const MEMORY_SCALE = 2 * 1024 ** 3;
	const rows = $derived(
		data.containers.toSorted(
			(a, b) => (a.app ?? '~').localeCompare(b.app ?? '~') || a.name.localeCompare(b.name)
		)
	);
	const summary = $derived(containerSummary(rows));
	const host = $derived(data.host);

	let logs = $state(null);
	let logsPanel = $state();
	let logsText = $state();
	let opener = null;

	$effect(() => {
		const timer = setInterval(invalidateAll, 10_000);
		return () => clearInterval(timer);
	});

	const bytes = (n) =>
		n == null
			? '–'
			: n >= 1024 ** 3
				? `${(n / 1024 ** 3).toFixed(1)} GB`
				: `${Math.round(n / 1024 ** 2)} MB`;
	const isDown = (c) => c.state === 'exited' || c.state === 'dead';
	const stateText = (c) =>
		isDown(c) && c.exitCode != null ? `${c.state} (${c.exitCode})` : c.state;

	async function showLogs(c, button) {
		opener = button;
		logs = { name: c.container, text: null, error: null };
		await tick();
		logsPanel?.focus();
		try {
			const res = await fetch(`/containers/${encodeURIComponent(c.container)}/logs`);
			const body = await res.text();
			if (logs?.name !== c.container) return;
			if (res.ok) logs.text = body || '(no output)';
			else logs.error = res.status === 404 ? 'That container is gone.' : 'Could not reach Docker.';
			await tick();
			if (logsText) logsText.scrollTop = logsText.scrollHeight;
		} catch {
			if (logs?.name === c.container) logs.error = 'Could not reach the server.';
		}
	}

	function closeLogs() {
		logs = null;
		opener?.focus();
	}
</script>

<svelte:head><title>Containers · hupey.cloud</title></svelte:head>

<div class="wrap">
	<div class="hero">
		<div>
			<p class="eyebrow">Admin · refreshes every 10 s</p>
			<h1 class="h1">Containers</h1>
		</div>
		<a class="btn" href="https://auth.hupey.cloud/if/admin/" rel="noopener">
			Open Authentik admin
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.4"
				aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg
			>
		</a>
	</div>

	{#if data.loadError}
		<p class="muted" role="status">{data.loadError} Container state is unknown.</p>
	{:else}
		<div class="tiles">
			<div class="tile ok">
				<div class="num">{summary.running} / {summary.total}</div>
				<div>containers running, {summary.apps} apps</div>
			</div>
			<div class="tile info">
				<div class="num">{bytes(summary.memory)}</div>
				<div>
					{host ? `memory used of ${bytes(host.memory.total)}` : 'memory used, host size unknown'}
				</div>
			</div>
			<div class="tile" class:bad={summary.toCheck.length}>
				<div class="num">
					{summary.toCheck.length ? `${summary.toCheck.length} to check` : 'All clear'}
				</div>
				<div>{summary.toCheck.join(', ') || 'nothing needs a look'}</div>
			</div>
		</div>

		<div class="t-wrap">
			<table class="t">
				<thead>
					<tr>
						<th scope="col" style="width: 12%">App</th>
						<th scope="col" style="width: 24%">Container</th>
						<th scope="col" style="width: 16%">State</th>
						<th scope="col" style="width: 12%">Uptime</th>
						<th scope="col" style="width: 22%">Memory</th>
						<th scope="col" style="width: 14%">Actions</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as c (c.id)}
						<tr>
							<th scope="row">{c.app ?? 'other'}</th>
							<td class="t-name"><code>{c.container}</code></td>
							<td data-label="State">
								<span class="st" class:bad={isDown(c)}>
									<span
										class="sq"
										class:bad={isDown(c)}
										class:wait={c.state === 'restarting' || c.health === 'starting'}
										aria-hidden="true"
									></span>
									{stateText(c)}
								</span>
							</td>
							<td data-label="Uptime">{uptime(c.startedAt) ?? '–'}</td>
							<td class="t-mem" data-label="Memory">
								<div class="mem">
									<span>{bytes(c.memory)}</span>
									<span class="mem-track"
										><span
											class="bar-fill"
											style="width: {Math.min(100, ((c.memory ?? 0) / MEMORY_SCALE) * 100)}%"
										></span></span
									>
								</div>
							</td>
							<td class="t-acts">
								<div class="acts">
									{#if c.locked}
										<span
											class="ib lock"
											role="img"
											aria-label="{c.container} is locked"
											title="Sign-in or this page needs it running"
										>
											<svg
												width="18"
												height="18"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2.4"
												aria-hidden="true"
												><rect x="5" y="11" width="14" height="10" /><path
													d="M8 11V7a4 4 0 0 1 8 0v4"
												/></svg
											>
										</span>
									{/if}
									<button
										class="ib"
										aria-label="Logs for {c.container}"
										title="Logs"
										onclick={(e) => showLogs(c, e.currentTarget)}
									>
										<svg
											width="18"
											height="18"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2.4"
											aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg
										>
									</button>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	{#if logs}
		<section class="logs" aria-label="Logs for {logs.name}" tabindex="-1" bind:this={logsPanel}>
			<div class="hero" style="align-items: center">
				<h2 style="margin: 0; font-size: 18px">Logs: <code>{logs.name}</code>, last 100 lines</h2>
				<button class="btn2" onclick={closeLogs}>Close</button>
			</div>
			{#if logs.error}
				<p role="status">{logs.error}</p>
			{:else if logs.text == null}
				<p role="status">Loading…</p>
			{:else}
				<pre tabindex="0" bind:this={logsText}>{logs.text}</pre>
			{/if}
		</section>
	{/if}

	<p class="muted">
		{#if host}
			Host: CPU {Math.round(host.cpu)}%{host.temp != null ? `, ${Math.round(host.temp)}°C` : ''},
			disk {bytes(host.disk.used)} of {bytes(host.disk.total)}.
		{:else}
			Host stats are unavailable.
		{/if}
		Bars show memory against 2 GB. The lock marks a container that sign-in or this page needs.
	</p>
</div>
