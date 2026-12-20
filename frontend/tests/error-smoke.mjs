// Smoke test for the error page (404, 403, other codes). Needs `npm run dev` running.
// Usage: node tests/error-smoke.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { contrastProblems } from './lib/contrast.mjs';

const base = process.argv[2] ?? 'http://localhost:5173';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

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
		const expectedStatus = /Failed to load resource: the server responded with a status of 40[34]/;
		if (m.type() === 'error' && !expectedStatus.test(m.text())) consoleErrors.push(m.text());
	});
	return page;
}

async function looksRight(page, label) {
	const problems = await contrastProblems(page);
	assert.deepEqual(problems, [], `${label} low contrast: ${problems.join('; ')}`);
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
	assert.equal(overflow, false, `${label} scrolls sideways`);
}

async function showsError(page, path, { status, code, title }) {
	const res = await page.goto(`${base}${path}`);
	assert.equal(res.status(), status);
	await page.getByRole('heading', { level: 1, name: title }).waitFor();
	assert.equal(await page.locator('.err-code').innerText(), code);
	assert.equal(await page.locator('.hb').count(), 1, 'site wrapper');
	assert.equal(await page.locator('.hdr').count(), 1, 'new header');
	assert.equal(
		await page.getByRole('button', { name: 'Toggle navigation menu' }).count(),
		0,
		'old hamburger'
	);
	await page.getByRole('link', { name: 'Back to home' }).waitFor();
}

try {
	const admin = await openAs(null);
	await check('unknown URL: 404 page with the new header only', async () => {
		await showsError(admin, '/no-such-page', { status: 404, code: '404', title: 'Nothing here' });
		await admin.getByRole('link', { name: 'Your account' }).waitFor();
		await looksRight(admin, '404');
		if (shots) await admin.screenshot({ path: `${shots}/desktop-404.png`, fullPage: true });
	});
	await check('unknown feature: 404 page inside the site layout', async () => {
		await showsError(admin, '/features/nope', { status: 404, code: '404', title: 'Nothing here' });
	});

	const plain = await openAs('user');
	await check('plain user on /containers: 403 admins only', async () => {
		await showsError(plain, '/containers', { status: 403, code: '403', title: 'Admins only' });
		await plain.getByText('Ask Alex if you need access.').waitFor();
		await looksRight(plain, '403');
		if (shots) await plain.screenshot({ path: `${shots}/desktop-403.png`, fullPage: true });
	});

	const anon = await openAs('none');
	await check('signed out: 404 offers Sign in, not Your account', async () => {
		await showsError(anon, '/no-such-page', { status: 404, code: '404', title: 'Nothing here' });
		assert.equal(await anon.getByRole('link', { name: 'Your account' }).count(), 0);
		const signIn = anon.locator('main').getByRole('link', { name: 'Sign in' });
		assert.equal(await signIn.getAttribute('href'), '/login?redirectTo=%2Fno-such-page');
	});

	const box = (page, sel) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().toJSON());
	const STATES = [
		['user', '/containers', { status: 403, code: '403', title: 'Admins only' }],
		[null, '/no-such-page', { status: 404, code: '404', title: 'Nothing here' }],
		[null, '/features/nope', { status: 404, code: '404', title: 'Nothing here' }],
		['none', '/no-such-page', { status: 404, code: '404', title: 'Nothing here' }]
	];

	for (const [who, path, want] of STATES) {
		const tablet = await openAs(who, { width: 768, height: 1024 });
		await check(
			`tablet 768: ${want.code} on ${path} (${who ?? 'admin'}) sits beside the code box`,
			async () => {
				await showsError(tablet, path, want);
				const code = await box(tablet, '.err-code');
				const text = await box(tablet, '.err-text');
				assert.ok(
					text.left >= code.right,
					`text starts at ${text.left}, code ends at ${code.right}`
				);
				await looksRight(tablet, `tablet ${path}`);
			}
		);
		await tablet.context().close();

		const phone = await openAs(who, { width: 390, height: 844 });
		await check(
			`phone 390: ${want.code} on ${path} (${who ?? 'admin'}) fills the width and the screen`,
			async () => {
				await showsError(phone, path, want);
				const code = await box(phone, '.err-code');
				const main = await box(phone, '.err-wrap');
				assert.ok(code.width >= main.width - 16, `code box ${code.width} of ${main.width} px`);
				const actions = await box(phone, '.err-actions');
				assert.ok(actions.bottom <= 844, `buttons end at ${actions.bottom} px`);
				await looksRight(phone, `phone ${path}`);
			}
		);
		await phone.context().close();
	}

	const small = await openAs(null, { width: 360, height: 780 });
	await check('phone 360: 404 fits with good contrast', async () => {
		await showsError(small, '/no-such-page', { status: 404, code: '404', title: 'Nothing here' });
		await looksRight(small, 'phone 360 404');
		if (shots) await small.screenshot({ path: `${shots}/phone-404.png`, fullPage: true });
	});

	await check('phone 360: the site menu makes the error page inert', async () => {
		await small.getByRole('button', { name: 'Menu', exact: true }).click();
		await small.locator('main[inert]').waitFor({ state: 'attached', timeout: 3000 });
	});

	await check('no script errors in the browser', async () => {
		assert.deepEqual(consoleErrors, [], consoleErrors.slice(0, 3).join(' || '));
	});
} finally {
	await browser.close();
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
