// Smoke test for /recipes/import at four screen sizes. Needs `npm run dev` running.
// The fetch and save actions are answered in the browser with canned results, so no post is
// read and nothing is written to Mealie. The bad-link error and the guards run on the real server.
// Usage: node tests/recipe-import-smoke.mjs [baseUrl] [videoDir]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import * as devalue from 'devalue';
import { contrastProblems } from './lib/contrast.mjs';

const base = process.argv[2] ?? 'http://localhost:5185';
const videos = process.argv[3];
if (videos) mkdirSync(videos, { recursive: true });

const SIZES = {
	desktop: { width: 1920, height: 1080 },
	laptop: { width: 1440, height: 900 },
	tablet: { width: 768, height: 1024 },
	mobile: { width: 390, height: 844 }
};

const POST_URL = 'https://www.instagram.com/p/sample/';
const CAPTION = `Crispy chili garlic noodles 🌶️
Serves 2

Ingredients
- 200 g wheat noodles
- 4 cloves garlic, minced
- 2 tbsp chili crisp
- 1 tbsp soy sauce
- 1 tsp black vinegar
- 2 spring onions

Steps
1. Boil the noodles, then drain.
2. Fry garlic in oil until golden.
3. Toss everything together and serve.`;
const MEALIE_LINK = 'https://recipes.hupey.cloud/g/home/r/crispy-chili-garlic-noodles';

// Recording only: bring a change below the fold to the middle of the screen and hold it
async function show(locator) {
	if (!videos) return;
	await locator.evaluate((el) => el.scrollIntoView({ block: 'center' }));
	await locator.page().waitForTimeout(1200);
}

// Recording: system Chrome crops tall viewports, so CHROME_PATH can name a Playwright headless shell
const browser = await chromium.launch({
	...(process.env.CHROME_PATH
		? { executablePath: process.env.CHROME_PATH }
		: { channel: 'chrome' }),
	...(videos && { slowMo: 350 })
});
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

const actionResult = (data) => ({
	status: 200,
	contentType: 'application/json',
	body: JSON.stringify({ type: 'success', status: 200, data: devalue.stringify(data) })
});

async function open(viewport, auth) {
	const context = await browser.newContext({
		viewport,
		...(videos && { recordVideo: { dir: videos, size: viewport } })
	});
	if (auth) await context.addCookies([{ name: 'dev_auth', value: auth, url: base }]);
	const page = await context.newPage();
	page.setDefaultTimeout(5_000);
	page.on('pageerror', (err) => consoleErrors.push(err.message));
	page.on('console', (m) => {
		if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) consoleErrors.push(m.text());
	});
	await page.route('**/recipes/import?/fetch', (route, req) => {
		if (!req.postData()?.includes(encodeURIComponent(POST_URL))) return route.continue();
		const post = {
			url: POST_URL,
			title: '',
			caption: CAPTION,
			author: 'sample.kitchen',
			thumbnail: null
		};
		return route.fulfill(actionResult({ post, text: CAPTION }));
	});
	await page.route('**/recipes/import?/save', (route) =>
		route.fulfill(
			actionResult({ saved: { name: 'Crispy chili garlic noodles', link: MEALIE_LINK } })
		)
	);
	return page;
}

async function looksRight(page, label) {
	const problems = await contrastProblems(page);
	assert.deepEqual(problems, [], `${label} low contrast: ${problems.join('; ')}`);
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
	assert.equal(overflow, false, `${label} scrolls sideways`);
}

const currentStep = (page) =>
	page.locator('[aria-label="Steps"] [aria-current="step"]').innerText();

for (const [size, viewport] of Object.entries(SIZES)) {
	const page = await open(viewport);
	const small = viewport.width < 900;

	await check(`${size}: signed out, the page sends you to sign in`, async () => {
		await page.context().addCookies([{ name: 'dev_auth', value: 'none', url: base }]);
		await page.goto(`${base}/recipes/import`);
		assert.equal(new URL(page.url()).pathname, '/login');
		await page.waitForTimeout(800);
		await page.context().addCookies([{ name: 'dev_auth', value: 'user', url: base }]);
	});

	await check(`${size}: step 1 in the site shell, signed in as a member`, async () => {
		const res = await page.goto(`${base}/recipes/import`);
		assert.equal(res.status(), 200);
		assert.equal(await page.locator('.hb').count(), 1, 'site shell');
		await page.getByRole('heading', { level: 1, name: 'Import a recipe' }).waitFor();
		assert.match(await currentStep(page), /1 · Link/);
		await page.getByLabel('Post link').waitFor();
		await looksRight(page, `${size} step 1`);
		if (small) {
			await page.locator('.hdr').getByRole('button', { name: 'Menu' }).click();
			const menu = page.getByRole('navigation', { name: 'Menu' });
			await menu.getByRole('button', { name: 'Features' }).click();
			await menu.locator('#mm-features').waitFor();
			await page.waitForTimeout(400);
			await page.keyboard.press('Escape');
		}
	});

	await check(`${size}: a link that is not Instagram or TikTok shows an alert`, async () => {
		await page.getByLabel('Post link').fill('https://example.com/recipe');
		await page.getByRole('button', { name: 'Fetch caption' }).click();
		const alert = page.getByRole('alert');
		await alert.waitFor();
		assert.match(await alert.innerText(), /Instagram or TikTok/);
		assert.match(await currentStep(page), /1 · Link/);
		await looksRight(page, `${size} error`);
	});

	await check(`${size}: step 2 preview follows the caption`, async () => {
		await page.getByLabel('Post link').fill(POST_URL);
		await page.getByRole('button', { name: 'Fetch caption' }).click();
		const preview = page.getByRole('region', { name: 'Preview' });
		await preview.getByRole('heading', { name: 'Crispy chili garlic noodles' }).waitFor();
		await show(preview.getByText(/Ingredients · 6/));
		assert.match(await currentStep(page), /2 · Check caption/);
		assert.equal(await page.getByRole('alert').count(), 0, 'old error cleared');
		assert.match(await preview.textContent(), /Ingredients · 6/);
		assert.match(await preview.textContent(), /Steps · 3/);
		await page.getByLabel('Caption').press('End');
		await page.getByLabel('Caption').pressSequentially('\n4. Eat while hot.', { delay: 40 });
		await preview.getByText('Steps · 4').waitFor();
		await show(preview.getByText('Eat while hot.'));
		await looksRight(page, `${size} step 2`);
	});

	await check(`${size}: step 3 saved, then import another`, async () => {
		await show(page.getByRole('button', { name: 'Save to Mealie' }));
		await page.getByRole('button', { name: 'Save to Mealie' }).click();
		await page.getByRole('heading', { name: 'Crispy chili garlic noodles is in Mealie' }).waitFor();
		assert.match(await currentStep(page), /3 · Saved/);
		const open = page.getByRole('link', { name: /Open in Mealie/ });
		assert.equal(await open.getAttribute('href'), MEALIE_LINK);
		assert.equal(await open.getAttribute('target'), '_blank');
		await looksRight(page, `${size} saved`);
		await page.waitForTimeout(600);
		await page.getByRole('button', { name: 'Import another' }).click();
		assert.equal(await page.getByLabel('Post link').inputValue(), '');
		assert.match(await currentStep(page), /1 · Link/);
	});

	await page.waitForTimeout(400);
	await page.context().close();
}

const viewer = await open(SIZES.laptop, 'admin');
await check('an admin can import too', async () => {
	const res = await viewer.goto(`${base}/recipes/import`);
	assert.equal(res.status(), 200);
});
await viewer.context().close();

const member = await open(SIZES.laptop, 'user');
await check('a member sees the import tile on the recipes feature page', async () => {
	await member.goto(`${base}/features/recipes`);
	const tile = member.getByRole('link', { name: /Open the importer/ });
	assert.equal(await tile.getAttribute('href'), '/recipes/import');
	assert.equal(await member.getByText('Admins only').count(), 0, 'admin badge');
});
await member.context().close();

const signedOut = await open(SIZES.laptop, 'none');
await check('signed out: the page sends you to sign in', async () => {
	await signedOut.goto(`${base}/recipes/import`);
	assert.equal(new URL(signedOut.url()).pathname, '/login');
});
for (const action of ['fetch', 'save']) {
	await check(`signed out: POST ?/${action} redirects to sign in`, async () => {
		const res = await fetch(`${base}/recipes/import?/${action}`, {
			method: 'POST',
			// The enhanced form's JSON reply: the action's own result, with no page load after it
			headers: { cookie: 'dev_auth=none', origin: base, accept: 'application/json' },
			body: new URLSearchParams({ url: POST_URL, text: CAPTION, name: 'x' })
		});
		const result = await res.json();
		assert.equal(result.type, 'redirect');
		assert.match(result.location, /^\/login\?redirectTo=/);
	});
}
await signedOut.context().close();

await check('no console errors', () => assert.deepEqual(consoleErrors, []));

await browser.close();
if (failures) {
	console.log(`${failures} failed`);
	process.exit(1);
}
console.log('all passed');
