// Smoke test for the 3D model viewer at /model-preview, an admin tool that renders a model to a PNG.
// Needs `npm run dev` running. Usage: node tests/model-preview-smoke.mjs [baseUrl]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { contrastProblems } from './lib/contrast.mjs';

const base = process.argv[2] ?? 'http://localhost:5173';
const url = `${base}/model-preview`;
const browser = await chromium.launch({ channel: 'chrome' });
const consoleErrors = [];
let failures = 0;
let current = '';

async function check(name, fn) {
	current = name;
	try {
		await fn();
		console.log(`ok   ${name}`);
	} catch (err) {
		failures++;
		console.log(`FAIL ${name}: ${err.message.split('\n').slice(0, 4).join(' | ')}`);
	}
}

// a fill before hydration is lost, so fill again until the page shows the state
async function fillUntil(field, value, shown) {
	for (let attempt = 0; attempt < 10; attempt++) {
		await field.fill(value);
		if (
			await shown().then(
				() => true,
				() => false
			)
		)
			return;
	}
	throw new Error(`the page never reacted to ${value}`);
}

async function openAs(who, viewport = { width: 1280, height: 900 }) {
	const context = await browser.newContext({ viewport, acceptDownloads: true });
	await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
	await context.addCookies([{ name: 'dev_auth', value: who, url: base }]);
	const page = await context.newPage();
	page.on('pageerror', (err) => consoleErrors.push(`${who}: ${err.message}`));
	page.on('console', (m) => {
		const expected403 = who === 'user' && m.text().includes('403');
		// Each goto cancels the model download of the page it leaves
		const abortedLoad = m.text() === 'Error in asyncWritable: Failed to fetch';
		if (m.type() === 'error' && !expected403 && !abortedLoad)
			consoleErrors.push(`${current}: ${m.text()}`);
	});
	return page;
}

const visitor = await openAs('none');
await check('signed out: sent to sign in, and back here afterwards', async () => {
	await visitor.goto(`${url}?rot=45`);
	await visitor.waitForURL(`${base}/login?redirectTo=%2Fmodel-preview%3Frot%3D45`);
});
await visitor.context().close();

const plain = await openAs('user');
await check('plain user: 403', async () => {
	const res = await plain.goto(url);
	assert.equal(res.status(), 403);
	assert.equal(await plain.getByRole('button', { name: 'Download PNG' }).count(), 0);
});
await check('plain user: no link to the tool in the header', async () => {
	await plain.goto(`${base}/features/recipes`);
	await plain.getByText('Dev user').waitFor();
	assert.equal(await plain.locator('header a[href="/model-preview"]').count(), 0);
});
await plain.context().close();

const admin = await openAs('admin');
await check('admin: the page in the shared shell, as the design', async () => {
	const res = await admin.goto(url);
	assert.equal(res.status(), 200);
	assert.equal(await admin.locator('.hb').count(), 1);
	await admin.getByRole('heading', { level: 1, name: '3D model viewer' }).waitFor();
	assert.equal(await admin.title(), '3D model viewer · hupey.cloud');
	assert.equal(
		await admin
			.locator('.wrap')
			.getByText(/model preview/i)
			.count(),
		0
	);
	await admin.getByText('Admin tool', { exact: true }).waitFor();
	await admin.getByRole('img', { name: /model render/i }).waitFor();
	for (const name of ['Model', /Rotation/, /Vertical position/, /Size/])
		await admin.getByLabel(name, { exact: typeof name === 'string' }).waitFor();
	await admin.getByRole('button', { name: 'Download PNG' }).waitFor();
	await admin.getByRole('button', { name: 'Copy link with settings' }).waitFor();
});

await check('admin: link to the tool in the header, marked current', async () => {
	await admin.goto(url);
	const link = admin.locator('header a[href="/model-preview"]');
	assert.equal(await link.getAttribute('aria-current'), 'page');
});

await check('admin: settings in the URL fill the form', async () => {
	await admin.goto(`${url}?model=/models/hupey-cloud.gltf&rot=35&y=0.2&scale=3`);
	assert.equal(
		await admin.getByLabel('Model', { exact: true }).inputValue(),
		'/models/hupey-cloud.gltf'
	);
	assert.equal(await admin.getByLabel(/Rotation/).inputValue(), '35');
	assert.equal(await admin.getByLabel(/Vertical position/).inputValue(), '0.2');
	assert.equal(await admin.getByLabel(/Size/).inputValue(), '3');
	await admin.getByText('Rotation · 35°').waitFor();
});

await check('admin: a model from another site is not loaded', async () => {
	await admin.goto(`${url}?model=https://evil.example/x.glb`);
	assert.equal(
		await admin.getByLabel('Model', { exact: true }).inputValue(),
		'/models/hupey-cloud.gltf'
	);
});

await check('admin: a bad model path is flagged and not used', async () => {
	await admin.goto(url);
	const field = admin.getByLabel('Model', { exact: true });
	await fillUntil(field, 'https://evil.example/x.glb', () =>
		admin.getByText('Use a .gltf or .glb file under /models/.').waitFor({ timeout: 1000 })
	);
	assert.equal(await field.getAttribute('aria-invalid'), 'true');
	assert.ok(!admin.url().includes('evil'), admin.url());
});

await check('admin: moving a slider updates the URL', async () => {
	await admin.goto(url);
	await fillUntil(admin.getByLabel(/Rotation/), '90', () =>
		admin.waitForURL(/[?&]rot=90(&|$)/, { timeout: 1000 })
	);
});

await check('admin: Copy link copies this page with its settings', async () => {
	await admin.goto(`${url}?rot=45`);
	await admin.getByRole('button', { name: 'Copy link with settings' }).click();
	await admin
		.getByRole('status')
		.getByText(/copied/i)
		.waitFor();
	const copied = await admin.evaluate(() => navigator.clipboard.readText());
	assert.equal(new URL(copied).pathname, '/model-preview');
	assert.equal(new URL(copied).searchParams.get('rot'), '45');
});

await check('admin: Download PNG saves a PNG named for the preview folder', async () => {
	await admin.goto(url);
	await admin.locator('canvas').waitFor({ timeout: 15_000 });
	const [download] = await Promise.all([
		admin.waitForEvent('download', { timeout: 15_000 }),
		admin.getByRole('button', { name: 'Download PNG' }).click()
	]);
	assert.equal(download.suggestedFilename(), 'hupey-cloud.png');
});
await check('admin: Copy link says so when the clipboard refuses', async () => {
	await admin.goto(url);
	await admin.evaluate(() => {
		navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
	});
	await admin.getByRole('button', { name: 'Copy link with settings' }).click();
	await admin.getByRole('status').getByText('Could not copy').waitFor();
	assert.equal(
		await admin
			.getByRole('status')
			.getByText(/copied/i)
			.count(),
		0
	);
});

await check('admin: Download PNG before the model loads saves nothing and says why', async () => {
	await admin.route('**/models/**', () => {});
	try {
		await admin.goto(url);
		await admin.locator('canvas').waitFor({ timeout: 15_000 });
		let downloaded = false;
		admin.once('download', () => (downloaded = true));
		await admin.getByRole('button', { name: 'Download PNG' }).click();
		await admin
			.getByRole('status')
			.getByText(/not loaded yet/)
			.waitFor();
		assert.equal(downloaded, false);
	} finally {
		await admin.unrouteAll({ behavior: 'ignoreErrors' });
	}
});
await admin.context().close();

for (const [device, viewport] of [
	['desktop', { width: 1920, height: 1080 }],
	['laptop', { width: 1440, height: 900 }],
	['tablet', { width: 768, height: 1024 }],
	['phone', { width: 390, height: 844 }]
]) {
	const p = await openAs('admin', viewport);
	await check(`${device}: readable, no sideways scroll, 44 px targets`, async () => {
		await p.goto(url);
		await p.getByRole('heading', { level: 1, name: '3D model viewer' }).waitFor();
		const problems = await contrastProblems(p);
		assert.deepEqual(problems, [], `low contrast: ${problems.join('; ')}`);
		const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
		assert.equal(overflow, false, 'scrolls sideways');
		for (const el of await p.locator('main button, main input').all()) {
			const h = await el.evaluate((e) => e.getBoundingClientRect().height);
			assert.ok(h >= 44, `${await el.evaluate((e) => e.outerHTML.slice(0, 60))} is ${h} px`);
		}
	});
	await p.context().close();
}

await check('no script errors in the browser', async () => {
	assert.deepEqual(consoleErrors, [], consoleErrors.slice(0, 3).join(' || '));
});

await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
