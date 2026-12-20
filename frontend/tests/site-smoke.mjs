// Smoke test for the site pages (home, features). Needs `npm run dev` running.
// Locally Docker, Mealie and the game servers are out of reach, so it also checks that each page
// still renders with a plain "could not reach" line. Recipe checks follow the Mealie account tile.
// Usage: node tests/site-smoke.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { contrastProblems } from './lib/contrast.mjs';

const base = process.argv[2] ?? 'http://localhost:5173';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const FEATURES = ['recipes', 'gym', 'minecraft', 'terraria'];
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

async function open(viewport) {
	const context = await browser.newContext({ viewport });
	await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
	const page = await context.newPage();
	page.on('pageerror', (err) => consoleErrors.push(err.message));
	page.on('console', (m) => {
		const expected404 = m.location().url.endsWith('/features/nope');
		if (m.type() === 'error' && !expected404) consoleErrors.push(m.text());
	});
	return page;
}

async function looksRight(page, label) {
	const problems = await contrastProblems(page);
	assert.deepEqual(problems, [], `${label} low contrast: ${problems.join('; ')}`);
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
	assert.equal(overflow, false, `${label} scrolls sideways`);
}

const page = await open({ width: 1280, height: 900 });

await check('home: band, four feature tiles with a status, no old menu', async () => {
	const res = await page.goto(base);
	assert.equal(res.status(), 200);
	await page.getByRole('heading', { level: 1, name: 'Take to the skies' }).waitFor();
	const tiles = await page.locator('.ftile').allInnerTexts();
	assert.equal(tiles.length, 4);
	for (const t of tiles) assert.match(t, /Running|Starting|Stopped|Unhealthy|Unknown/);
	assert.equal(await page.locator('.hb').count(), 1);
	assert.equal(await page.getByRole('button', { name: /menu/i }).count(), 0, 'old hamburger');
	await page.getByRole('link', { name: 'See my work' }).waitFor();
	await looksRight(page, 'home');
	if (shots) await page.screenshot({ path: `${shots}/home.png`, fullPage: true });
});

await check('home: Docker unreachable shows the status line', async () => {
	await page.goto(base);
	await page.getByText('Could not reach Docker').waitFor();
});

await check('containers: Docker unreachable shows the line, logs say 502', async () => {
	const res = await page.goto(`${base}/containers`);
	assert.equal(res.status(), 200);
	await page.getByText('Could not reach Docker.').waitFor();
	assert.equal(await page.locator('table').count(), 0);
	const logs = await page.request.get(`${base}/containers/mealie/logs`);
	assert.equal(logs.status(), 502);
});

await check('header: Features menu opens, Escape closes it and returns focus', async () => {
	await page.goto(base);
	const button = page.getByRole('button', { name: 'Features' });
	await button.click();
	await page.locator('#features-menu').getByRole('link', { name: 'Gym' }).waitFor();
	await page.keyboard.press('Escape');
	assert.equal(await page.locator('#features-menu').count(), 0);
	assert.equal(await button.evaluate((b) => b === document.activeElement), true);
});

await check('header: the dev admin sees Containers and their name', async () => {
	await page.goto(base);
	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Containers' })
		.waitFor();
	await page.getByText('Dev admin').waitFor();
});

const BLOCK_COLOURS = [
	'rgb(34, 197, 94)',
	'rgb(255, 45, 45)',
	'rgb(255, 214, 10)',
	'rgb(168, 85, 247)'
];
const logoFills = (scope) =>
	page
		.locator(`${scope} svg rect`)
		.evaluateAll((rects) => rects.map((r) => getComputedStyle(r).fill));

await check('header: block logo in four colours, and the same logo in the home band', async () => {
	await page.goto(base);
	assert.deepEqual(await logoFills('.hdr .brand'), BLOCK_COLOURS);
	assert.deepEqual(await logoFills('.band h1'), BLOCK_COLOURS);
});

await check('header: 6 px stripe in four colours under it', async () => {
	await page.goto(base);
	const style = await page.locator('.hdr').evaluate((e) => {
		const s = getComputedStyle(e);
		return { width: s.borderBottomWidth, image: s.borderImageSource };
	});
	assert.equal(style.width, '6px');
	for (const rgb of ['34, 197, 94', '255, 45, 45', '255, 214, 10', '168, 85, 247']) {
		assert.ok(style.image.includes(`rgb(${rgb})`), `stripe lacks rgb(${rgb}): ${style.image}`);
	}
});

await check('header: the current page button is white with black text', async () => {
	await page.goto(`${base}/features/gym`);
	const features = page.getByRole('button', { name: 'Features' });
	const colours = await features.evaluate((b) => {
		const s = getComputedStyle(b);
		return [s.backgroundColor, s.color];
	});
	assert.deepEqual(colours, ['rgb(255, 255, 255)', 'rgb(0, 0, 0)']);
});

await check('header: name links to the account page, Sign out has a border', async () => {
	await page.goto(base);
	const account = page.locator('.hdr').getByRole('link', { name: 'Dev admin' });
	assert.equal(await account.getAttribute('href'), '/account');
	const signOut = page.locator('.hdr').getByRole('button', { name: 'Sign out' });
	assert.equal(await signOut.evaluate((b) => getComputedStyle(b).borderTopWidth), '2px');
});

await check('buttons: the main button is yellow, the danger button stays red', async () => {
	await page.goto(`${base}/account`);
	const bg = await page
		.getByRole('link', { name: /Manage account/ })
		.evaluate((b) => getComputedStyle(b).backgroundColor);
	await page.goto(`${base}/features/recipes`);
	assert.equal(bg, 'rgb(255, 214, 10)');
	const stop = await page.evaluate(() => {
		const hb = document.querySelector('.hb');
		const b = document.createElement('button');
		b.className = 'btn stop';
		hb.append(b);
		const colour = getComputedStyle(b).backgroundColor;
		b.remove();
		return colour;
	});
	assert.equal(stop, 'rgb(255, 45, 45)');
});

await check('shared styles: violet token, chips and eyebrows in each block colour', async () => {
	await page.goto(base);
	const got = await page.evaluate(() => {
		const hb = document.querySelector('.hb');
		const bgOf = (cls) => {
			const el = document.createElement('span');
			el.className = cls;
			hb.append(el);
			const colour = getComputedStyle(el).backgroundColor;
			el.remove();
			return colour;
		};
		return {
			violet: getComputedStyle(hb).getPropertyValue('--violet').trim(),
			chips: ['ok', 'warn', 'bad', 'violet', 'dim'].map((c) => bgOf(`chip ${c}`)),
			eyebrows: ['ok', 'warn', 'bad', 'violet'].map((c) => bgOf(`eyebrow ${c}`))
		};
	});
	const blocks = ['rgb(34, 197, 94)', 'rgb(255, 214, 10)', 'rgb(255, 45, 45)', 'rgb(168, 85, 247)'];
	assert.equal(got.violet, '#a855f7');
	assert.deepEqual(got.chips, [...blocks, 'rgb(212, 212, 212)']);
	assert.deepEqual(got.eyebrows, blocks);
});

for (const id of FEATURES) {
	await check(`feature ${id}: renders with status and no 500`, async () => {
		const res = await page.goto(`${base}/features/${id}`);
		assert.equal(res.status(), 200);
		await page.getByRole('heading', { level: 1 }).waitFor();
		assert.match(
			await page.locator('.pill').innerText(),
			/Running|Starting|Stopped|Unhealthy|Unknown/i
		);
		await looksRight(page, id);
		if (shots) await page.screenshot({ path: `${shots}/feature-${id}.png`, fullPage: true });
	});
}

// The import tile must match the member's Mealie link: open when linked, locked otherwise.
const IMPORT_TILE = {
	linked: { link: 'Open the importer', text: /Paste a recipe link/ },
	unlinked: { link: 'Sign in to Mealie', text: /Locked until you sign in to Mealie/ },
	unknown: { link: null, text: /could not check your Mealie account/ }
};
async function checkImportTile(p) {
	await p.goto(`${base}/features/recipes`);
	const account = p
		.getByRole('article')
		.filter({ has: p.getByRole('heading', { name: 'Your Mealie account' }) });
	const tile = p
		.getByRole('article')
		.filter({ has: p.getByRole('heading', { name: 'Import a recipe' }) });
	await account.waitFor();
	const state = (await account.getByText('Could not reach Mealie.').count())
		? 'unknown'
		: (await account.getByText('Not linked yet').count())
			? 'unlinked'
			: 'linked';
	const want = IMPORT_TILE[state];
	await tile.getByText(want.text).waitFor();
	assert.equal(await tile.getByText('Locked', { exact: true }).count(), state === 'linked' ? 0 : 1);
	assert.equal(await tile.getByRole('link').count(), want.link ? 1 : 0);
	if (want.link) await tile.getByRole('link', { name: want.link }).waitFor();
	return state;
}

await check(
	'recipes: Mealie down shows the could-not-reach line, the import tile follows the Mealie account',
	async () => {
		await checkImportTile(page);
		assert.ok((await page.getByText('Could not reach Mealie.').count()) >= 1);
		assert.equal(
			await page.getByRole('link', { name: 'Open Mealie' }).getAttribute('href'),
			'https://recipes.hupey.cloud'
		);
	}
);

await check(
	'minecraft: real address copies; server down shows the could-not-reach line',
	async () => {
		await page.goto(`${base}/features/minecraft`);
		await page.getByText('hupey.cloud:25565').waitFor();
		await page.getByRole('button', { name: 'Copy' }).click();
		await page.getByRole('button', { name: 'Copied' }).waitFor();
		assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'hupey.cloud:25565');
		await page.getByText('Could not reach the Minecraft server.').waitFor();
	}
);

await check('terraria: real address, no sample data', async () => {
	await page.goto(`${base}/features/terraria`);
	await page.getByText('hupey.cloud:7777').waitFor();
	assert.equal(await page.getByText(/sample/i).count(), 0);
});

await check('gym: Open openGym goes to gym.hupey.cloud', async () => {
	await page.goto(`${base}/features/gym`);
	assert.equal(
		await page.getByRole('link', { name: 'Open openGym' }).getAttribute('href'),
		'https://gym.hupey.cloud'
	);
});

await check('feature page: Docker unreachable shows the status line', async () => {
	await page.goto(`${base}/features/gym`);
	await page.getByText('Could not reach Docker').waitFor();
});

await check('copy: a failed clipboard write does not say Copied', async () => {
	const p = await browser.newPage();
	await p.addInitScript(() => {
		navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
	});
	await p.goto(`${base}/features/minecraft`);
	await p.getByRole('button', { name: 'Copy' }).click();
	await p.getByRole('button', { name: 'Copy failed' }).waitFor();
	assert.equal(await p.getByRole('button', { name: 'Copied' }).count(), 0);
	await p.close();
});

await check('unknown feature is a 404', async () => {
	const res = await page.goto(`${base}/features/nope`);
	assert.equal(res.status(), 404);
});

// A fresh page, not open(): the 3D model is not in a fresh checkout, so its 404 is not ours.
for (const viewport of [
	{ width: 1280, height: 900 },
	{ width: 360, height: 800 }
]) {
	await check(`portfolio at ${viewport.width} px: site header, yellow date chips`, async () => {
		const p = await browser.newPage({ viewport });
		const res = await p.goto(`${base}/portfolio`);
		assert.equal(res.status(), 200);
		assert.equal(await p.locator('.hb').count(), 1);
		assert.equal(await p.locator('.hdr').count(), 1);
		const menuButtons = await p.getByRole('button', { name: /menu/i }).count();
		const headerMenuButtons = await p
			.locator('.hdr')
			.getByRole('button', { name: /menu/i })
			.count();
		assert.equal(menuButtons - headerMenuButtons, 0, 'old hamburger');
		assert.equal(await p.locator('.grain, .beams').count(), 0, 'old sky decoration');
		await p.getByRole('heading', { level: 1, name: 'Alex Huper' }).waitFor();

		const dates = p.locator('.chip.warn');
		assert.equal(await dates.count(), 7, 'six roles and one degree');
		for (const bg of await dates.evaluateAll((els) =>
			els.map((e) => getComputedStyle(e).backgroundColor)
		))
			assert.equal(bg, 'rgb(255, 214, 10)');

		await p.getByRole('heading', { name: 'Pinned repositories' }).waitFor();
		const repos = await p.locator('a.repo').count();
		const reposDown = await p.getByText("Couldn't load repositories").count();
		assert.ok(repos > 0 || reposDown === 1, 'repo cards or the fallback line');
		assert.equal(await p.locator('.skills dt').count(), 3);

		await looksRight(p, `portfolio ${viewport.width}`);
		if (shots)
			await p.screenshot({ path: `${shots}/portfolio-${viewport.width}.png`, fullPage: true });
		await p.close();
	});
}

const LAYOUT = ['display', 'font-size', 'grid-template-columns', 'gap', 'justify-content'];
const layoutOf = (p) =>
	p.evaluate(
		(props) =>
			[...document.body.querySelectorAll('*')].map((el) =>
				props.map((n) => getComputedStyle(el).getPropertyValue(n)).join('|')
			),
		LAYOUT
	);

// Layout CSS stays in the page after client-side navigation, so the old pages must not change.
for (const [from, link, to] of [
	['/', 'See my work', '/portfolio'],
	['/account', /^Import a recipe/, '/recipes/import'],
	['/features/gym', 'Containers', '/containers']
]) {
	await check(`${to} looks the same when reached from ${from}`, async () => {
		const p = await browser.newPage();
		await p.goto(`${base}${to}`);
		await p.waitForLoadState('networkidle');
		const fresh = await layoutOf(p);
		await p.goto(`${base}${from}`);
		await p.getByRole('link', { name: link, exact: true }).first().click();
		await p.waitForURL(`${base}${to}`);
		await p.waitForLoadState('networkidle');
		const changed = (await layoutOf(p)).filter((v, i) => v !== fresh[i]).length;
		assert.equal(changed, 0, `${changed} elements changed layout`);
		await p.close();
	});
}

const TILES = ['Recipes', 'Import a recipe', 'Gym', 'Minecraft', 'Terraria'];
const rowValue = (p, label) =>
	p.locator('.acct-row', { hasText: label }).locator('.acct-val').innerText();

await check('account: in the site shell with the account details and five tiles', async () => {
	const res = await page.goto(`${base}/account`);
	assert.equal(res.status(), 200);
	assert.equal(await page.locator('.hb').count(), 1);
	assert.equal(await page.getByRole('button', { name: /menu/i }).count(), 0, 'old hamburger');
	await page.getByRole('heading', { level: 1, name: 'Hi, Dev' }).waitFor();
	await page.getByText('Your account', { exact: true }).waitFor();
	assert.equal(await page.locator('.acct-av').innerText(), 'DA');
	assert.equal(await rowValue(page, 'Email'), 'dev@localhost');
	assert.equal(await rowValue(page, 'Role'), 'ADMIN');
	assert.equal(await rowValue(page, 'Signed in with'), 'auth.hupey.cloud');
	const tiles = page.getByRole('region', { name: 'Jump back in' }).getByRole('link');
	assert.deepEqual(
		(await tiles.allInnerTexts()).map((t) => t.split('\n')[0].trim()),
		TILES
	);
	assert.equal(
		await page.getByRole('link', { name: 'Import a recipe' }).getAttribute('href'),
		'/recipes/import'
	);
	await looksRight(page, 'account');
	if (shots) await page.screenshot({ path: `${shots}/account.png`, fullPage: true });
});

await check('account: Manage account opens Authentik in a new tab', async () => {
	await page.goto(`${base}/account`);
	const manage = page.getByRole('link', { name: /Manage account/ });
	assert.equal(await manage.getAttribute('href'), 'https://auth.hupey.cloud/if/user/');
	assert.equal(await manage.getAttribute('target'), '_blank');
	assert.match(await manage.getAttribute('rel'), /noopener/);
	await page.locator('main').getByRole('button', { name: 'Sign out' }).waitFor();
});

async function openAs(who) {
	const p = await open({ width: 1280, height: 900 });
	await p.context().addCookies([{ name: 'dev_auth', value: who, url: base }]);
	return p;
}

const plain = await openAs('user');
await check('plain user: no Containers link, and the same import tile as an admin', async () => {
	await checkImportTile(plain);
	await plain.getByRole('banner').getByText('Dev user').waitFor();
	const nav = plain.getByRole('navigation', { name: 'Main' });
	assert.equal(await nav.getByRole('link', { name: 'Containers' }).count(), 0);
});
await check('account: a plain user is a Member', async () => {
	await plain.goto(`${base}/account`);
	await plain.getByRole('heading', { level: 1, name: 'Hi, Dev' }).waitFor();
	assert.equal(await rowValue(plain, 'Role'), 'MEMBER');
});
await plain.context().close();

const visitor = await openAs('none');
await check('signed out: home is public with a Sign in link', async () => {
	const res = await visitor.goto(base);
	assert.equal(res.status(), 200);
	await visitor.getByRole('link', { name: 'Sign in' }).waitFor();
	assert.equal(await visitor.locator('.ftile').count(), 4);
});
await check('signed out: the header shows only the logo and Sign in', async () => {
	await visitor.goto(base);
	assert.equal(await visitor.getByRole('navigation', { name: 'Main' }).count(), 0);
	assert.equal(await visitor.getByRole('button', { name: 'Features' }).count(), 0);
	const links = await visitor.locator('.hdr :is(a, button):visible').allInnerTexts();
	assert.deepEqual(
		links.map((t) => t.trim()),
		['hupey.cloud', 'Sign in']
	);
});
await check('signed out: a feature page sends you to sign in', async () => {
	await visitor.goto(`${base}/features/minecraft`);
	assert.match(
		new URL(visitor.url()).pathname + new URL(visitor.url()).search,
		/^\/login\?redirectTo=%2Ffeatures%2Fminecraft$/
	);
});
await check('signed out: /account sends you to sign in and back', async () => {
	await visitor.goto(`${base}/account?tab=x`);
	const u = new URL(visitor.url());
	assert.equal(u.pathname + u.search, '/login?redirectTo=%2Faccount%3Ftab%3Dx');
});
const signedOutBar = (p) => p.getByRole('status').filter({ hasText: 'You are signed out.' });
await check(
	'signed out: the note shows once, under the header, and leaves the address',
	async () => {
		await visitor.goto(`${base}/?signedout=1`);
		await signedOutBar(visitor).waitFor();
		await visitor.waitForURL(`${base}/`);
		const [hdr, bar, band] = await Promise.all(
			['.hdr', '.signed-out', '.band'].map((s) =>
				visitor.locator(s).evaluate((e) => e.getBoundingClientRect())
			)
		);
		assert.ok(
			Math.abs(bar.top - hdr.bottom) <= 1,
			`bar is ${bar.top - hdr.bottom} px below the header`
		);
		assert.ok(band.top >= bar.bottom - 1, 'bar sits above the hero');
		assert.equal(Math.round(bar.width), Math.round(hdr.width), 'bar spans the page');
		await looksRight(visitor, 'signed-out note');
		await visitor.reload();
		await visitor.getByRole('heading', { level: 1 }).waitFor();
		assert.equal(await signedOutBar(visitor).count(), 0, 'note came back on reload');
	}
);
await check('signed out: Dismiss hides the note and puts focus on the heading', async () => {
	await visitor.goto(`${base}/?signedout=1`);
	const dismiss = signedOutBar(visitor).getByRole('button', { name: 'Dismiss' });
	const box = await dismiss.boundingBox();
	assert.ok(box.width >= 44 && box.height >= 44, `Dismiss is ${box.width}x${box.height}`);
	await dismiss.click();
	assert.equal(await signedOutBar(visitor).count(), 0);
	assert.equal(await visitor.evaluate(() => document.activeElement?.tagName), 'H1');
});
await check('signed out: the note fits a phone', async () => {
	await visitor.setViewportSize({ width: 360, height: 780 });
	await visitor.goto(`${base}/?signedout=1`);
	await signedOutBar(visitor).waitFor();
	await looksRight(visitor, 'phone signed-out note');
	await visitor.setViewportSize({ width: 1280, height: 900 });
});
await visitor.context().close();

await check('signed in: no signed-out note, even with the flag', async () => {
	await page.goto(`${base}/?signedout=1`);
	await page.getByRole('heading', { level: 1 }).waitFor();
	assert.equal(await signedOutBar(page).count(), 0);
});
await check('Sign out returns to the home page with the signed-out flag', async () => {
	const p = await open({ width: 1280, height: 900 });
	await p.route('**/auth/signout', (route) =>
		route.fulfill({
			json: { url: new URLSearchParams(route.request().postData()).get('callbackUrl') }
		})
	);
	for (const [path, button] of [
		['/features/recipes', p.locator('.hdr').getByRole('button', { name: 'Sign out' })],
		['/account', p.locator('main').getByRole('button', { name: 'Sign out' })]
	]) {
		await p.goto(`${base}${path}`);
		const [posted] = await Promise.all([p.waitForRequest('**/auth/signout'), button.click()]);
		const callback = new URLSearchParams(posted.postData()).get('callbackUrl');
		assert.equal(callback, '/?signedout=1', `Sign out on ${path}`);
		await p.waitForURL(`${base}/?signedout=1`);
	}
	await p.context().close();
});

const devices = { phone: { width: 390, height: 844 }, tablet: { width: 768, height: 1024 } };
for (const [device, viewport] of Object.entries(devices)) {
	const p = await open(viewport);
	await check(`${device}: logo link is 44 px tall, pages fit the screen`, async () => {
		await p.goto(base);
		const h = await p.locator('.brand').evaluate((e) => e.getBoundingClientRect().height);
		assert.ok(h >= 44, `logo link is ${h} px`);
		await looksRight(p, `${device} home`);
		for (const id of FEATURES) {
			await p.goto(`${base}/features/${id}`);
			await looksRight(p, `${device} ${id}`);
		}
		await p.goto(`${base}/account`);
		await looksRight(p, `${device} account`);
		if (shots) await p.screenshot({ path: `${shots}/${device}-recipes.png`, fullPage: true });
	});
	if (device === 'phone') {
		await check('phone: header ends by 190 px', async () => {
			await p.goto(base);
			const bottom = await p.locator('.hdr').evaluate((e) => e.getBoundingClientRect().bottom);
			assert.ok(bottom <= 190, `header ends at ${bottom} px`);
		});
	}
	await p.context().close();
}

await check('no script errors in the browser', async () => {
	assert.deepEqual(consoleErrors, [], consoleErrors.slice(0, 3).join(' || '));
});

await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
