// Smoke test for the sign-in page. Needs `npm run dev` running.
// Usage: node tests/login-smoke.mjs [baseUrl] [screenshotDir]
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

async function openSignedOut(viewport) {
	const context = await browser.newContext({ viewport });
	await context.addCookies([{ name: 'dev_auth', value: 'none', url: base }]);
	const page = await context.newPage();
	page.on('pageerror', (err) => consoleErrors.push(err.message));
	page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
	return page;
}

const page = await openSignedOut({ width: 1280, height: 800 });

await check('login: shared header and styles, no old menu', async () => {
	const res = await page.goto(`${base}/login`);
	assert.equal(res.status(), 200);
	assert.equal(await page.locator('.hb').count(), 1);
	assert.equal(await page.locator('.hdr').count(), 1);
	assert.equal(await page.getByRole('button', { name: /menu/i }).count(), 0, 'old hamburger');
});

await check('login: header Sign in is the current page, white with black text', async () => {
	await page.goto(`${base}/login`);
	const signIn = page.locator('.hdr').getByRole('link', { name: 'Sign in' });
	assert.equal(await signIn.getAttribute('aria-current'), 'page');
	const colours = await signIn.evaluate((a) => {
		const s = getComputedStyle(a);
		return [s.backgroundColor, s.color];
	});
	assert.deepEqual(colours, ['rgb(255, 255, 255)', 'rgb(0, 0, 0)']);
	await page.goto(`${base}/login?redirectTo=%2Fcontainers`);
	const href = await page
		.locator('.hdr')
		.getByRole('link', { name: 'Sign in' })
		.getAttribute('href');
	assert.equal(href, '/login?redirectTo=%2Fcontainers', 'keeps the return path, not /login');
});

await check('login: tag, heading and intro', async () => {
	await page.goto(`${base}/login`);
	await page.getByText('Members only', { exact: true }).waitFor();
	await page.getByRole('heading', { level: 1, name: 'Sign in' }).waitFor();
	await page
		.getByText('One account opens the recipes, the gym log and the game servers.')
		.waitFor();
	await page.getByText('No account? Ask Alex for an invite.').waitFor();
});

await check('login: yellow Continue button', async () => {
	await page.goto(`${base}/login`);
	const button = page.getByRole('button', { name: 'Continue with hupey.cloud account' });
	const bg = await button.evaluate((b) => getComputedStyle(b).backgroundColor);
	assert.equal(bg, 'rgb(255, 214, 10)');
});

await check('login: shows where you go after sign in, /account by default', async () => {
	await page.goto(`${base}/login`);
	assert.equal((await page.locator('.after code').innerText()).trim(), '/account');
	await page.goto(`${base}/login?redirectTo=%2Ffeatures%2Frecipes`);
	assert.equal((await page.locator('.after code').innerText()).trim(), '/features/recipes');
});

await check('login: no error box without ?error', async () => {
	await page.goto(`${base}/login`);
	assert.equal(await page.getByRole('alert').count(), 0);
});

for (const code of ['OAuthCallbackError', 'Configuration', 'anything']) {
	await check(`login: ?error=${code} shows the red alert`, async () => {
		await page.goto(`${base}/login?error=${code}`);
		const alert = page.getByRole('alert');
		assert.equal((await alert.innerText()).trim(), 'Sign-in failed. Try again.');
		const bg = await alert.evaluate((a) => getComputedStyle(a).backgroundColor);
		assert.equal(bg, 'rgb(255, 45, 45)');
	});
}

// Its own page: locally the sign-in call fails (no Authentik), which is not a page error.
await check('login: Continue hands redirectTo to the sign-in call', async () => {
	const context = await browser.newContext();
	await context.addCookies([{ name: 'dev_auth', value: 'none', url: base }]);
	const p = await context.newPage();
	await p.goto(`${base}/login?redirectTo=%2Ffeatures%2Frecipes`);
	const [posted] = await Promise.all([
		p.waitForRequest((r) => r.url().includes('/auth/signin/authentik')),
		p.getByRole('button', { name: 'Continue with hupey.cloud account' }).click()
	]);
	const body = new URLSearchParams(posted.postData() ?? '');
	assert.equal(body.get('callbackUrl'), '/features/recipes');
	await context.close();
});

for (const [device, viewport] of Object.entries({
	desktop: { width: 1280, height: 800 },
	phone: { width: 360, height: 780 }
})) {
	await check(`${device}: login fits the screen with readable contrast, error shown`, async () => {
		const p = await openSignedOut(viewport);
		await p.goto(`${base}/login?error=OAuthCallbackError&redirectTo=%2Ffeatures%2Frecipes`);
		const problems = await contrastProblems(p);
		assert.deepEqual(problems, [], `low contrast: ${problems.join('; ')}`);
		const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
		assert.equal(overflow, false, 'scrolls sideways');
		const size = await p
			.getByRole('button', { name: 'Continue with hupey.cloud account' })
			.evaluate((b) => getComputedStyle(b).fontSize);
		assert.equal(size, device === 'phone' ? '15px' : '17px', 'Continue font size');
		if (shots) await p.screenshot({ path: `${shots}/login-${device}.png`, fullPage: true });
		await p.context().close();
	});
}

await check('no script errors in the browser', async () => {
	assert.deepEqual(consoleErrors, [], consoleErrors.join(' // '));
});

await browser.close();
if (failures) {
	console.log(`${failures} failed`);
	process.exit(1);
}
