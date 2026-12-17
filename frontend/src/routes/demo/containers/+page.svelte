<script>
	import {
		containers,
		apps,
		recentActions,
		sampleLog,
		MEMORY_SCALE,
		HOST_MEMORY
	} from '$lib/demo/containers.js';

	let { data } = $props();

	// A local copy so the sample actions can change state; nothing leaves the browser.
	let rows = $state(containers.map((c) => ({ ...c })));
	let log = $state([...recentActions]);
	let confirming = $state(null);
	let busy = $state({});
	let logsFor = $state(null);

	const mb = (n) =>
		n == null
			? '–'
			: n >= 1024 ** 3
				? `${(n / 1024 ** 3).toFixed(1)} GB`
				: `${Math.round(n / 1024 ** 2)} MB`;
	const isDown = (c) => c.state === 'exited';
	const running = $derived(rows.filter((c) => c.state === 'running').length);
	const toCheck = $derived(rows.filter((c) => c.state !== 'running'));
	const memUsed = $derived(rows.reduce((sum, c) => sum + (c.mem ?? 0), 0));

	function appStatus(app) {
		const cs = rows.filter((c) => c.app === app);
		if (cs.some(isDown)) return { text: 'Down', down: true, up: '' };
		if (cs.some((c) => c.state !== 'running')) return { text: 'Starting', up: '' };
		return { text: 'Up', up: `up ${cs[0].up}` };
	}

	function record(what) {
		log = [{ who: 'Sample admin', what, when: 'just now' }, ...log];
	}

	function stop(c) {
		c.state = 'exited';
		c.up = null;
		c.mem = null;
		confirming = null;
		record(`stopped ${c.name}`);
	}

	function act(c, verb, past) {
		busy[c.name] = `${verb}…`;
		setTimeout(() => {
			busy[c.name] = null;
			c.state = 'running';
			c.up = '0m';
			if (verb === 'Updating') c.update = false;
			record(`${past} ${c.name}`);
		}, 900);
	}
</script>

<svelte:head><title>Containers · hupey.cloud demo</title></svelte:head>

<div class="wrap">
	{#if !data.isAdmin}
		<div>
			<p class="eyebrow">Status · refreshes every 10 s</p>
			<h1 class="h1">
				{apps.every((a) => !appStatus(a.app).down) ? 'Everything is up' : 'Something is down'}
			</h1>
		</div>
		<div class="ucards">
			{#each apps as a (a.app)}
				{@const s = appStatus(a.app)}
				<div class="ucard" class:down={s.down}>
					<div>
						<div style="font-size: 20px; font-weight: 700">{a.label}</div>
						<div class="muted">{a.app}</div>
					</div>
					<div class="ucard-row">
						<span class="st"
							><span class="sq" class:wait={s.text === 'Starting'} aria-hidden="true"
							></span>{s.text}</span
						>
						<span>{s.up}</span>
					</div>
				</div>
			{/each}
		</div>
		<p class="muted">Something down for a while? Tell an admin. Sample data only.</p>
	{:else}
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

		<div class="tiles">
			<div class="tile ok">
				<div class="num">{running} / {rows.length}</div>
				<div>containers running, 9 apps</div>
			</div>
			<div class="tile info">
				<div class="num">{mb(memUsed)}</div>
				<div>memory used of {HOST_MEMORY}</div>
			</div>
			<div class="tile" class:bad={toCheck.length}>
				<div class="num">{toCheck.length ? `${toCheck.length} to check` : 'All clear'}</div>
				<div>{toCheck.map((c) => `${c.name} ${c.state}`).join(', ') || 'nothing needs a look'}</div>
			</div>
		</div>

		<div class="t-wrap">
			<table class="t">
				<thead>
					<tr>
						<th scope="col" style="width: 11%">App</th>
						<th scope="col" style="width: 17%">Container</th>
						<th scope="col" style="width: 14%">State</th>
						<th scope="col" style="width: 10%">Uptime</th>
						<th scope="col" style="width: 18%">Memory</th>
						<th scope="col" style="width: 30%">Actions</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as c (c.name)}
						<tr>
							<th scope="row">{c.app}</th>
							<td class="t-name">
								<div class="mem">
									<code>{c.name}</code>
									{#if c.update}<span class="upd">update available</span>{/if}
								</div>
							</td>
							<td data-label="State">
								<span class="st" class:bad={isDown(c)}>
									<span
										class="sq"
										class:bad={isDown(c)}
										class:wait={c.state === 'starting'}
										aria-hidden="true"
									></span>
									{isDown(c) ? 'exited (0)' : c.state}
								</span>
							</td>
							<td data-label="Uptime">{c.up ?? '–'}</td>
							<td class="t-mem" data-label="Memory">
								<div class="mem">
									<span>{mb(c.mem)}</span>
									<span class="mem-track"
										><span
											class="bar-fill"
											style="width: {Math.min(100, ((c.mem ?? 0) / MEMORY_SCALE) * 100)}%"
										></span></span
									>
								</div>
							</td>
							<td class="t-acts">
								{#if confirming === c.name}
									<div class="acts">
										<span>Stop {c.name}?</span>
										<button class="btn stop" onclick={() => stop(c)}>Stop</button>
										<button class="btn2" onclick={() => (confirming = null)}>Cancel</button>
									</div>
								{:else if busy[c.name]}
									<span class="busy" role="status">{busy[c.name]}</span>
								{:else}
									<div class="acts">
										{#if isDown(c)}
											<button
												class="ib"
												aria-label="Start {c.name}"
												title="Start"
												onclick={() => act(c, 'Starting', 'started')}
											>
												<svg
													width="18"
													height="18"
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2.4"
													aria-hidden="true"><path d="M7 5v14l12-7z" /></svg
												>
											</button>
										{:else if c.locked}
											<span
												class="ib lock"
												role="img"
												aria-label="{c.name} cannot be stopped here"
												title="Stopping it would cut off sign-in or this page"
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
										{:else}
											<button
												class="ib warn"
												aria-label="Stop {c.name}"
												title="Stop"
												onclick={() => (confirming = c.name)}
											>
												<svg
													width="18"
													height="18"
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2.4"
													aria-hidden="true"><rect x="6" y="6" width="12" height="12" /></svg
												>
											</button>
										{/if}
										<button
											class="ib"
											aria-label="Restart {c.name}"
											title="Restart"
											onclick={() => act(c, 'Restarting', 'restarted')}
										>
											<svg
												width="18"
												height="18"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2.4"
												aria-hidden="true"
												><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg
											>
										</button>
										<button
											class="ib"
											aria-label="Update {c.name}"
											title="Update"
											onclick={() => act(c, 'Updating', 'updated')}
										>
											<svg
												width="18"
												height="18"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2.4"
												aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg
											>
										</button>
										<button
											class="ib"
											aria-label="Logs for {c.name}"
											title="Logs"
											onclick={() => (logsFor = c.name)}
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
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		{#if logsFor}
			<section class="logs" aria-label="Logs for {logsFor}">
				<div class="hero" style="align-items: center">
					<h2 style="margin: 0; font-size: 18px">Logs: <code>{logsFor}</code></h2>
					<button class="btn2" onclick={() => (logsFor = null)}>Close</button>
				</div>
				<pre>{sampleLog(logsFor)}</pre>
			</section>
		{/if}

		<section>
			<h2 class="h2" style="margin-bottom: 12px">Recent actions</h2>
			<ul class="actions-list">
				{#each log as l, i (i)}
					<li><span>{l.who} {l.what}</span><span class="muted">{l.when}</span></li>
				{/each}
			</ul>
		</section>
		<p class="muted">
			Bars show memory against 2 GB. The lock means stopping it here would cut off sign-in or this
			page; restart still works. Sample data only.
		</p>
	{/if}
</div>
