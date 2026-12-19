// A member's import is owned by their own Mealie user. Needs the dev server started with
// MEALIE_API=<mock> MEALIE_API_TOKEN=mock-token, and `node tests/mock-mealie.mjs` running.
// The post fetch is answered in the browser; the save runs on the real server against the mock.
// Usage: node tests/recipe-owner-smoke.mjs [baseUrl] [mockUrl] [videoDir]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import * as devalue from 'devalue';

const base = process.argv[2] ?? 'http://localhost:5185';
const mock = process.argv[3] ?? 'http://127.0.0.1:5199';
const videos = process.argv[4];
if (videos) mkdirSync(videos, { recursive: true });

const SIZES = {
	desktop: { width: 1920, height: 1080 },
	laptop: { width: 1440, height: 900 },
	tablet: { width: 768, height: 1024 },
	mobile: { width: 390, height: 844 }
};
const POST_URL = 'https://www.instagram.com/p/sample/';
const CAPTION = `Crispy chili garlic noodles
Serves 2

Ingredients
- 200 g wheat noodles
- 2 tbsp chili crisp

Steps
1. Boil the noodles.
2. Toss with the chili crisp.`;

const browser = await chromium.launch({
	...(process.env.CHROME_PATH
		? { executablePath: process.env.CHROME_PATH }
		: { channel: 'chrome' }),
	...(videos && { slowMo: 350 })
});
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
const mockCall = async (path, method = 'GET') => (await fetch(`${mock}${path}`, { method })).json();

async function memberPage(viewport) {
	const context = await browser.newContext({
		viewport,
		...(videos && { recordVideo: { dir: videos, size: viewport } })
	});
	await context.addCookies([{ name: 'dev_auth', value: 'user', url: base }]);
	const page = await context.newPage();
	page.setDefaultTimeout(8_000);
	await page.route('**/recipes/import?/fetch', (route) => {
		const post = {
			url: POST_URL,
			title: '',
			caption: CAPTION,
			author: 'sample.kitchen',
			thumbnail: null
		};
		const data = devalue.stringify({ post, text: CAPTION });
		return route.fulfill({
			status: 200,
			contentType: 'application/json',
			body: JSON.stringify({ type: 'success', status: 200, data })
		});
	});
	return page;
}

async function importAsMember(page) {
	// A click before hydration posts the form natively, without use:enhance
	await page.goto(`${base}/recipes/import`, { waitUntil: 'networkidle' });
	await page.getByLabel('Post link').fill(POST_URL);
	await page.getByRole('button', { name: 'Fetch caption' }).click();
	const save = page.getByRole('button', { name: 'Save to Mealie' });
	await save.evaluate((el) => el.scrollIntoView({ block: 'center' }));
	await save.click();
	await page.getByRole('heading', { name: /is in Mealie/ }).waitFor();
}

for (const [size, viewport] of Object.entries(SIZES)) {
	const page = await memberPage(viewport);
	// Recording walks every state: linked tiles, import, owner, then the unlinked lock
	const hold = async (locator) => {
		if (!videos) return;
		await locator.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await page.waitForTimeout(1500);
	};
	const tile = (title) => page.getByRole('article').filter({ hasText: title });
	await check(`${size}: a member's import is owned by their Mealie user`, async () => {
		await mockCall('/__reset', 'POST');
		if (videos) {
			await page.goto(`${base}/features/recipes`);
			await hold(tile('Your Mealie account').getByText('dev@localhost'));
		}
		await importAsMember(page);
		const [recipe, ...rest] = await mockCall('/__recipes');
		assert.equal(rest.length, 0, 'one recipe');
		assert.equal(recipe.userId, 'u-member');
		if (videos) {
			await page.waitForTimeout(1200);
			await page.goto(`${mock}/__recipes.html`);
			await page.getByRole('cell', { name: 'Dev user' }).waitFor();
			await page.waitForTimeout(1500);
		}
	});
	if (videos) {
		await check(`${size}: an unlinked member sees the lock`, async () => {
			await mockCall('/__reset', 'POST');
			await mockCall('/__member-unlinked', 'POST');
			await page.goto(`${base}/features/recipes`);
			await hold(tile('Your Mealie account').getByText(/Not linked yet/));
			await hold(tile('Import a recipe').getByText('Locked', { exact: true }));
			await tile('Import a recipe').getByRole('link', { name: 'Sign in to Mealie' }).waitFor();
			await page.goto(`${base}/recipes/import`);
			await hold(page.getByRole('heading', { name: 'Import locked until you sign in to Mealie' }));
			await mockCall('/__reset', 'POST');
		});
	}
	await page.context().close();
}

const member = await memberPage(SIZES.laptop);
const recipesFeature = async () => {
	await member.goto(`${base}/features/recipes`);
	return {
		profile: member.getByRole('article').filter({ hasText: 'Your Mealie account' }),
		importTile: member.getByRole('article').filter({ hasText: 'Import a recipe' })
	};
};
const saveResult = async () => {
	const res = await fetch(`${base}/recipes/import?/save`, {
		method: 'POST',
		headers: { cookie: 'dev_auth=user', origin: base, accept: 'application/json' },
		body: new URLSearchParams({ url: POST_URL, text: CAPTION, name: 'x' })
	});
	return res.json();
};

await check(
	'linked member: the profile widget shows their Mealie account, import is open',
	async () => {
		await mockCall('/__reset', 'POST');
		const { profile, importTile } = await recipesFeature();
		await profile.getByText('Dev user').waitFor();
		await profile.getByText('dev@localhost').waitFor();
		assert.equal(await importTile.getByText('Locked').count(), 0);
		assert.equal(await importTile.locator('svg.lock-icon').count(), 0);
		assert.equal(await importTile.getByRole('link', { name: 'Open the importer' }).count(), 1);
	}
);

await check(
	'unlinked member: the import tile is locked and the profile says not linked',
	async () => {
		await mockCall('/__reset', 'POST');
		await mockCall('/__member-unlinked', 'POST');
		const { profile, importTile } = await recipesFeature();
		await profile.getByText(/Not linked yet/).waitFor();
		await importTile.getByText('Locked', { exact: true }).waitFor();
		assert.equal(await importTile.locator('.badge svg.lock-icon').count(), 1, 'lock icon');
		assert.equal(await importTile.getByRole('link', { name: 'Open the importer' }).count(), 0);
		assert.match(
			await importTile.getByRole('link', { name: 'Sign in to Mealie' }).getAttribute('href'),
			/^https:\/\/recipes\.hupey\.cloud/
		);
	}
);

await check('unlinked member: the import page is locked', async () => {
	await mockCall('/__reset', 'POST');
	await mockCall('/__member-unlinked', 'POST');
	await member.goto(`${base}/recipes/import`);
	await member
		.getByRole('heading', { name: 'Import locked until you sign in to Mealie' })
		.waitFor();
	assert.equal(await member.getByLabel('Post link').count(), 0);
	await member.getByRole('link', { name: /Sign in to Mealie/ }).waitFor();
});

await check('unlinked member: the save action refuses and writes nothing', async () => {
	const result = await saveResult();
	assert.equal(result.type, 'failure');
	assert.equal(result.status, 403);
	assert.equal((await mockCall('/__recipes')).length, 0);
});

await check('a failed Mealie user lookup locks import and writes nothing', async () => {
	await mockCall('/__reset', 'POST');
	await mockCall('/__users-fail', 'POST');
	await member.goto(`${base}/recipes/import`);
	await member.getByText(/could not check your Mealie account/i).waitFor();
	assert.equal(await member.getByLabel('Post link').count(), 0);
	assert.equal(await member.getByRole('link', { name: 'Sign in to Mealie' }).count(), 0);
	await member.getByRole('link', { name: 'Try again' }).waitFor();
	const { importTile } = await recipesFeature();
	await importTile.getByText('Locked', { exact: true }).waitFor();
	assert.equal(await importTile.getByRole('link', { name: 'Sign in to Mealie' }).count(), 0);
	const result = await saveResult();
	assert.equal(result.type, 'failure');
	assert.equal(result.status, 503);
	assert.equal((await mockCall('/__recipes')).length, 0);
});
await check(
	'a slow Mealie holds the recipes page no longer than the other Mealie reads',
	async () => {
		await mockCall('/__reset', 'POST');
		await mockCall('/__users-slow', 'POST');
		const started = Date.now();
		const { profile } = await recipesFeature();
		const took = Date.now() - started;
		await profile.getByText('Could not reach Mealie.').waitFor();
		assert.ok(took < 8_000, `page took ${took} ms`);
	}
);
await mockCall('/__reset', 'POST');
await member.context().close();

await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
