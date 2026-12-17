// Smoke test for /containers against a fake Docker API. Starts its own `vite dev` on a spare port
// with DOCKER_API pointed at the fake, so it needs no running dev server and no Docker.
// Usage: node tests/containers-smoke.mjs [screenshotDir]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { contrastProblems } from './lib/contrast.mjs';
import { frame } from './lib/docker-frame.mjs';

const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });

const MB = 1024 * 1024;
const started = new Date(Date.now() - (2 * 86_400_000 + 5 * 3_600_000)).toISOString();
const FAKE = [
	{ name: 'mealie', service: 'mealie', state: 'running', mem: 380 * MB },
	{ name: 'nginx', service: 'nginx', state: 'running', mem: 12 * MB },
	{ name: 'certbot', service: 'certbot', state: 'exited', mem: null, exitCode: 0 },
	{ name: 'gone', service: 'gym-api', state: 'running', mem: null },
	{ name: 'stray', service: 'stray', state: 'running', health: 'unhealthy', mem: 20 * MB }
];
const LOG = Array.from({ length: 150 }, (_, i) => `\u001b[32mline ${i + 1}\u001b[0m`).join('\n');

const docker = createServer((req, res) => {
	const url = new URL(req.url, 'http://docker');
	const json = (body) => res.end(JSON.stringify(body));
	if (url.pathname === '/containers/json') {
		return json(
			FAKE.map((c) => ({
				Id: `${c.name}000000000000`,
				Names: [`/${c.name}`],
				Image: `${c.name}:latest`,
				State: c.state,
				Status: c.state === 'running' ? 'Up 2 days' : `Exited (${c.exitCode}) 3 hours ago`,
				Labels: { 'com.docker.compose.service': c.service, 'cloud.name': `${c.name} label` }
			}))
		);
	}
	const [, , id, what] = url.pathname.split('/');
	const c = FAKE.find((f) => id === f.name || id === `${f.name}000000000000`);
	if (!c) return ((res.statusCode = 404), json({ message: 'No such container' }));
	if (what === 'json') {
		const running = c.state === 'running';
		return json({
			RestartCount: 0,
			State: {
				Running: running,
				StartedAt: started,
				ExitCode: c.exitCode ?? 0,
				...(c.health && { Health: { Status: c.health } })
			}
		});
	}
	if (what === 'stats') {
		return json({
			cpu_stats: { cpu_usage: { total_usage: 2 }, system_cpu_usage: 100 },
			precpu_stats: { cpu_usage: { total_usage: 1 }, system_cpu_usage: 50 },
			memory_stats: { usage: c.mem, stats: { inactive_file: 0 } }
		});
	}
	if (what === 'logs') {
		if (c.name === 'gone') return ((res.statusCode = 404), json({ message: 'No such container' }));
		if (c.name === 'nginx') return setTimeout(() => res.end(frame(1, 'slow nginx line\n')), 1_000);
		const tail = Number(url.searchParams.get('tail'));
		return res.end(frame(1, `${LOG.split('\n').slice(-tail).join('\n')}\n`));
	}
	res.statusCode = 404;
	res.end();
});
await new Promise((r) => docker.listen(0, '127.0.0.1', r));
const DOCKER_API = `http://127.0.0.1:${docker.address().port}`;

const PORT = 5187;
const base = `http://localhost:${PORT}`;
const vite = spawn('npx', ['vite', 'dev', '--port', String(PORT), '--strictPort'], {
	env: { ...process.env, DOCKER_API },
	stdio: ['ignore', 'pipe', 'pipe']
});
await new Promise((resolve, reject) => {
	const timer = setTimeout(() => reject(new Error('vite did not start in 60 s')), 60_000);
	vite.stdout.on(
		'data',
		(d) => d.toString().includes('Local:') && (clearTimeout(timer), resolve())
	);
	vite.on('exit', (code) => reject(new Error(`vite exited ${code}`)));
});

const browser = await chromium.launch({ channel: 'chrome' });
const consoleErrors = [];
let failures = 0;

async function check(name, fn) {
	try {
		await fn();
		console.log(`ok   ${name}`);
	} catch (err) {
		failures++;
		console.log(`FAIL ${name}: ${err.message.split('\n').slice(0, 4).join(' | ')}`);
	}
}

async function openAs(who, viewport = { width: 1280, height: 900 }) {
	const context = await browser.newContext({ viewport });
	if (who) await context.addCookies([{ name: 'dev_auth', value: who, url: base }]);
	const page = await context.newPage();
	page.on('pageerror', (err) => consoleErrors.push(err.message));
	page.on('console', (m) => {
		const expected = /\/containers(\/[^/]+\/logs)?$/.test(m.location().url);
		if (m.type() === 'error' && !expected) consoleErrors.push(m.text());
	});
	return page;
}

async function looksRight(page, label) {
	const problems = await contrastProblems(page);
	assert.deepEqual(problems, [], `${label} low contrast: ${problems.join('; ')}`);
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
	assert.equal(overflow, false, `${label} scrolls sideways`);
}

try {
	const admin = await openAs(null);

	await check('admin: real containers with state, uptime, memory and lock', async () => {
		const res = await admin.goto(`${base}/containers`);
		assert.equal(res.status(), 200);
		await admin.getByRole('heading', { level: 1, name: 'Containers' }).waitFor();
		assert.equal(await admin.locator('.hb').count(), 1);
		const rows = await admin.locator('tbody tr').allInnerTexts();
		assert.equal(rows.length, 5);
		assert.match(rows.at(-1), /^other\s+stray/, 'app-less rows sort last');
		assert.match(
			rows.find((r) => r.includes('stray')),
			/unhealthy/
		);
		assert.equal(
			await admin.locator('tbody tr', { hasText: 'stray' }).locator('.sq.bad').count(),
			1
		);
		const mealie = rows.find((r) => r.includes('mealie'));
		assert.match(mealie, /running/);
		assert.match(mealie, /2d 5h/);
		assert.match(mealie, /380 MB/);
		assert.match(
			rows.find((r) => r.includes('certbot')),
			/exited \(0\)/
		);
		await admin.getByRole('img', { name: 'nginx is locked' }).waitFor();
		assert.equal(await admin.getByRole('img', { name: 'mealie is locked' }).count(), 0);
		const tiles = await admin.locator('.tile').allInnerTexts();
		assert.match(tiles[0], /4 \/ 5/);
		assert.match(tiles[0], /3 apps/);
		assert.match(tiles[1], /1 not reporting/);
		assert.match(tiles[2], /2 to check/);
		assert.match(tiles[2], /certbot exited \(0\), stray unhealthy/);
		await looksRight(admin, 'desktop containers');
		if (shots) await admin.screenshot({ path: `${shots}/containers.png`, fullPage: true });
	});

	await check('admin: no Restart, Stop, Update or Recent actions', async () => {
		await admin.goto(`${base}/containers`);
		for (const name of [/^Restart/, /^Stop/, /^Update/, /^Start/]) {
			assert.equal(await admin.getByRole('button', { name }).count(), 0, String(name));
		}
		assert.equal(await admin.getByText('Recent actions').count(), 0);
	});

	await check('admin: Logs shows the last 100 lines without colour codes', async () => {
		await admin.goto(`${base}/containers`);
		await admin.getByRole('button', { name: 'Logs for mealie' }).click();
		const pre = admin.getByRole('region', { name: 'Logs for mealie' }).locator('pre');
		await pre.waitFor();
		const lines = (await pre.innerText()).split('\n');
		assert.equal(lines.length, 100);
		assert.equal(lines[0], 'line 51');
		assert.equal(lines.at(-1), 'line 150');
		const region = admin.getByRole('region', { name: 'Logs for mealie' });
		assert.equal(await region.evaluate((r) => r.contains(document.activeElement)), true);
		const atEnd = await pre.evaluate((p) => p.scrollTop + p.clientHeight >= p.scrollHeight - 2);
		assert.equal(atEnd, true, 'logs not scrolled to the newest line');
		await region.getByRole('button', { name: 'Close' }).click();
		const back = admin.getByRole('button', { name: 'Logs for mealie' });
		assert.equal(await back.evaluate((b) => b === document.activeElement), true);
		if (shots) await admin.screenshot({ path: `${shots}/containers-logs.png`, fullPage: true });
	});

	await check('admin: a slow logs reply does not replace logs opened after it', async () => {
		await admin.goto(`${base}/containers`);
		await admin.getByRole('button', { name: 'Logs for nginx' }).click();
		await admin.getByRole('button', { name: 'Logs for mealie' }).click();
		await admin.getByRole('region', { name: 'Logs for mealie' }).locator('pre').waitFor();
		await admin.waitForTimeout(1_500);
		const pre = admin.getByRole('region', { name: 'Logs for mealie' }).locator('pre');
		assert.doesNotMatch(await pre.innerText(), /slow nginx/);
	});

	await check('admin: Logs for a container Docker no longer has says so', async () => {
		await admin.goto(`${base}/containers`);
		await admin.getByRole('button', { name: 'Logs for gone' }).click();
		await admin.getByText('That container is gone.').waitFor();
	});

	await check('admin: Logs after the session ends says to sign in again', async () => {
		const ctx = admin.context();
		await admin.goto(`${base}/containers`);
		await ctx.addCookies([{ name: 'dev_auth', value: 'none', url: base }]);
		try {
			await admin.getByRole('button', { name: 'Logs for mealie' }).click();
			await admin
				.locator('.logs')
				.getByText(/sign in/i)
				.waitFor({ timeout: 5_000 });
		} finally {
			await ctx.clearCookies();
		}
	});

	await check('logs endpoint: text, no-store, refuses a name that changes the path', async () => {
		const ok = await admin.request.get(`${base}/containers/mealie/logs`);
		assert.equal(ok.status(), 200);
		assert.equal(ok.headers()['cache-control'], 'no-store');
		assert.match(ok.headers()['content-type'], /^text\/plain/);
		assert.equal(ok.headers()['x-content-type-options'], 'nosniff');
		const bad = await admin.request.get(`${base}/containers/a%3Fall=1/logs`);
		assert.equal(bad.status(), 400);
		const dot = await admin.request.get(`${base}/containers/.x/logs`);
		assert.equal(dot.status(), 400);
	});

	const plain = await openAs('user');
	await check('plain user: /containers is 403, and so are the logs', async () => {
		const res = await plain.goto(`${base}/containers`);
		assert.equal(res.status(), 403);
		assert.equal(await plain.locator('table').count(), 0);
		const logs = await plain.request.get(`${base}/containers/mealie/logs`);
		assert.equal(logs.status(), 403);
		assert.doesNotMatch(await logs.text(), /line \d/);
	});
	await plain.context().close();

	const visitor = await openAs('none');
	await check('signed out: /containers sends you to sign in, logs are 401', async () => {
		await visitor.goto(`${base}/containers`);
		const u = new URL(visitor.url());
		assert.equal(u.pathname + u.search, '/login?redirectTo=%2Fcontainers');
		const logs = await visitor.request.get(`${base}/containers/mealie/logs`);
		assert.equal(logs.status(), 401);
	});
	await visitor.context().close();

	for (const [device, viewport] of Object.entries({
		phone: { width: 390, height: 844 },
		tablet: { width: 768, height: 1024 }
	})) {
		const p = await openAs(null, viewport);
		await check(`${device}: containers page fits the screen`, async () => {
			await p.goto(`${base}/containers`);
			await p.locator('tbody tr').first().waitFor();
			await looksRight(p, `${device} containers`);
			if (shots) await p.screenshot({ path: `${shots}/${device}-containers.png`, fullPage: true });
		});
		await p.context().close();
	}

	await check('no script errors in the browser', async () => {
		assert.deepEqual(consoleErrors, [], consoleErrors.slice(0, 3).join(' || '));
	});
} finally {
	await browser.close();
	vite.kill();
	docker.close();
}

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
