// Smoke test for the tablet and phone header: Menu button, drop-down menu over a backdrop,
// nested Features list. Needs `npm run dev` running.
// Usage: node tests/header-smoke.mjs [baseUrl]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { contrastProblems } from './lib/contrast.mjs';

const base = process.argv[2] ?? 'http://localhost:5173';
const FEATURES = ['Recipes', 'Gym', 'Minecraft', 'Terraria'];
const ADMIN_FEATURES = [...FEATURES, '3D model viewer'];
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

async function openAs(who, viewport, options = {}) {
	const context = await browser.newContext({ viewport, ...options });
	if (who !== 'admin') await context.addCookies([{ name: 'dev_auth', value: who, url: base }]);
	const page = await context.newPage();
	page.setDefaultTimeout(5000);
	page.on('pageerror', (err) => consoleErrors.push(err.message));
	page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
	return page;
}

const hdr = (p) => p.locator('.hdr');
const menuButton = (p) => hdr(p).getByRole('button', { name: 'Menu' });
const menu = (p) => p.getByRole('navigation', { name: 'Menu' });
const backdrop = (p) => p.locator('.mm-backdrop');
const menuLinks = async (p) =>
	(await menu(p).locator(':scope > ul > li > :is(a, button)').allInnerTexts()).map((t) => t.trim());

async function openMenu(p) {
	await menuButton(p).click();
	await menu(p).waitFor();
	await p.waitForTimeout(400);
}

const devices = { phone: { width: 390, height: 844 }, tablet: { width: 768, height: 1024 } };

for (const [device, viewport] of Object.entries(devices)) {
	const p = await openAs('admin', viewport);
	await p.goto(base, { waitUntil: 'networkidle' });

	await check(
		`${device}: header shows logo, name and a closed Menu button, no desktop nav`,
		async () => {
			await hdr(p)
				.getByRole('link', { name: /hupey\.cloud/ })
				.waitFor();
			assert.ok(await hdr(p).getByText('Dev admin').isVisible(), 'name hidden');
			assert.equal(await menuButton(p).getAttribute('aria-expanded'), 'false');
			assert.equal(
				await hdr(p).getByRole('navigation', { name: 'Main' }).count(),
				0,
				'desktop nav'
			);
			assert.equal(await hdr(p).getByRole('button', { name: 'Sign out' }).count(), 0, 'Sign out');
			assert.equal(await menu(p).count(), 0, 'menu open on load');
		}
	);

	await check(
		`${device}: menu drops over the page under the header, behind is dimmed and inert`,
		async () => {
			const mainTop = await p.locator('.main').evaluate((e) => e.getBoundingClientRect().top);
			await openMenu(p);
			assert.equal(await menuButton(p).getAttribute('aria-expanded'), 'true');
			const pos = await menu(p).evaluate((e) => getComputedStyle(e.closest('.mm') ?? e).position);
			assert.equal(pos, 'fixed');
			const headerBottom = await hdr(p).evaluate((e) => e.getBoundingClientRect().bottom);
			const menuTop = await menu(p).evaluate((e) => e.getBoundingClientRect().top);
			assert.ok(
				Math.abs(menuTop - headerBottom) <= 1,
				`menu top ${menuTop}, header ${headerBottom}`
			);
			assert.equal(
				await p.locator('.main').evaluate((e) => e.getBoundingClientRect().top),
				mainTop
			);
			assert.ok(await backdrop(p).isVisible(), 'no backdrop');
			const dim = await backdrop(p).evaluate((e) => getComputedStyle(e).backgroundColor);
			assert.ok(!/^(transparent|rgba\(.*,\s*0\))$/.test(dim), `backdrop not dimmed: ${dim}`);
			assert.equal(await p.locator('.main').evaluate((e) => e.inert), true, 'page not inert');
			const focusInMenu = await menu(p).evaluate((e) => e.contains(document.activeElement));
			assert.ok(focusInMenu, 'focus did not move into the menu');
		}
	);

	await check(`${device}: admin menu has every option in order`, async () => {
		assert.deepEqual(await menuLinks(p), [
			'Home',
			'Portfolio',
			'Features',
			'Containers',
			'Account',
			'Sign out'
		]);
	});

	await check(`${device}: Features opens and closes a nested list`, async () => {
		const toggle = menu(p).getByRole('button', { name: 'Features' });
		assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
		await toggle.click();
		assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
		const sub = menu(p).locator('#mm-features');
		await sub.waitFor();
		assert.deepEqual(
			(await sub.getByRole('link').allInnerTexts()).map((t) => t.trim()),
			ADMIN_FEATURES
		);
		await toggle.click();
		assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
		await sub.waitFor({ state: 'detached' });
	});

	await check(
		`${device}: open menu text is readable, focus ring stays inside the item`,
		async () => {
			await menu(p).getByRole('button', { name: 'Features' }).click();
			await menu(p).locator('#mm-features').waitFor();
			await p.waitForTimeout(300);
			assert.deepEqual(await contrastProblems(p), []);
			await p.keyboard.press('Tab');
			const ring = await p.evaluate(() => {
				const s = getComputedStyle(document.activeElement);
				return {
					inMenu: !!document.activeElement.closest('.mm'),
					offset: parseFloat(s.outlineOffset)
				};
			});
			assert.ok(ring.inMenu, 'Tab left the menu');
			assert.ok(ring.offset < 0, `outline offset ${ring.offset}`);
			await menu(p).getByRole('button', { name: 'Features' }).click();
		}
	);

	await check(`${device}: Escape closes and returns focus to the Menu button`, async () => {
		await p.keyboard.press('Escape');
		await menu(p).waitFor({ state: 'detached' });
		assert.equal(await menuButton(p).getAttribute('aria-expanded'), 'false');
		assert.ok(await menuButton(p).evaluate((e) => e === document.activeElement), 'focus lost');
		assert.equal(await p.locator('.main').evaluate((e) => e.inert), false, 'page still inert');
	});

	await check(`${device}: tapping the backdrop closes it`, async () => {
		await openMenu(p);
		const vp = p.viewportSize();
		await p.mouse.click(vp.width / 2, vp.height - 10);
		await menu(p).waitFor({ state: 'detached' });
		await backdrop(p).waitFor({ state: 'detached' });
	});

	await check(
		`${device}: the link to the current page closes and refocuses the Menu button`,
		async () => {
			await openMenu(p);
			await menu(p).getByRole('link', { name: 'Home' }).click();
			await menu(p).waitFor({ state: 'detached' });
			assert.ok(await menuButton(p).evaluate((e) => e === document.activeElement), 'focus lost');
		}
	);

	await check(`${device}: a feature link closes the menu and goes to the page`, async () => {
		await openMenu(p);
		await menu(p).getByRole('button', { name: 'Features' }).click();
		await menu(p).getByRole('link', { name: 'Gym' }).click();
		await p.waitForURL(`${base}/features/gym`);
		await menu(p).waitFor({ state: 'detached' });
	});

	await check(`${device}: header scrolls with the page`, async () => {
		const pos = await hdr(p).evaluate((e) => getComputedStyle(e).position);
		assert.notEqual(pos, 'fixed');
		assert.notEqual(pos, 'sticky');
	});

	await check(`${device}: Sign out in the menu goes to the signed-out home`, async () => {
		await openMenu(p);
		const [posted] = await Promise.all([
			p.waitForRequest('**/auth/signout'),
			menu(p).getByRole('button', { name: 'Sign out' }).click()
		]);
		assert.equal(new URLSearchParams(posted.postData()).get('callbackUrl'), '/?signedout=1');
	});
	await p.context().close();
}

const phone = devices.phone;

const plain = await openAs('user', phone);
await check('phone, plain user: no admin links and no Import recipe', async () => {
	await plain.goto(base, { waitUntil: 'networkidle' });
	await openMenu(plain);
	assert.deepEqual(await menuLinks(plain), [
		'Home',
		'Portfolio',
		'Features',
		'Account',
		'Sign out'
	]);
	await menu(plain).getByRole('button', { name: 'Features' }).click();
	assert.deepEqual(
		(await menu(plain).locator('#mm-features').getByRole('link').allInnerTexts()).map((t) =>
			t.trim()
		),
		FEATURES
	);
});
await check('desktop, plain user: Features dropdown has no 3D model viewer', async () => {
	await plain.setViewportSize({ width: 1280, height: 900 });
	await plain.goto(base, { waitUntil: 'networkidle' });
	await hdr(plain).getByRole('button', { name: 'Features' }).click();
	assert.deepEqual(
		(await plain.locator('#features-menu').getByRole('link').allInnerTexts()).map((t) => t.trim()),
		FEATURES
	);
});
await plain.context().close();

const desk = await openAs('admin', { width: 1280, height: 900 });
await check(
	'desktop, admin: 3D model viewer ends the Features dropdown, no top-level link',
	async () => {
		await desk.goto(base, { waitUntil: 'networkidle' });
		const nav = desk.getByRole('navigation', { name: 'Main' });
		assert.equal(await nav.getByRole('link', { name: 'Model preview' }).count(), 0);
		await nav.getByRole('button', { name: 'Features' }).click();
		assert.deepEqual(
			(await desk.locator('#features-menu').getByRole('link').allInnerTexts()).map((t) => t.trim()),
			ADMIN_FEATURES
		);
	}
);
await check('desktop, admin on /model-preview: Features is on, the item is current', async () => {
	await desk.goto(`${base}/model-preview`, { waitUntil: 'networkidle' });
	const toggle = desk
		.getByRole('navigation', { name: 'Main' })
		.getByRole('button', { name: 'Features' });
	assert.ok(await toggle.evaluate((b) => b.classList.contains('on')), 'Features not marked');
	await toggle.click();
	const link = desk.locator('#features-menu').getByRole('link', { name: '3D model viewer' });
	assert.equal(await link.getAttribute('aria-current'), 'page');
	assert.equal(new URL(await link.evaluate((a) => a.href)).pathname, '/model-preview');
});
await desk.context().close();

const phoneAdmin = await openAs('admin', phone);
await check('phone, admin on /model-preview: nested item is current', async () => {
	await phoneAdmin.goto(`${base}/model-preview`, { waitUntil: 'networkidle' });
	await openMenu(phoneAdmin);
	const toggle = menu(phoneAdmin).getByRole('button', { name: 'Features' });
	assert.ok(await toggle.evaluate((b) => b.classList.contains('on')), 'Features not marked');
	await toggle.click();
	const link = menu(phoneAdmin)
		.locator('#mm-features')
		.getByRole('link', { name: '3D model viewer' });
	assert.equal(await link.getAttribute('aria-current'), 'page');
});
await phoneAdmin.context().close();

const visitor = await openAs('none', phone);
await check('phone, signed out: Sign in in the header, public options in the menu', async () => {
	await visitor.goto(base, { waitUntil: 'networkidle' });
	await hdr(visitor).getByRole('link', { name: 'Sign in' }).waitFor();
	await openMenu(visitor);
	assert.deepEqual(await menuLinks(visitor), ['Home', 'Portfolio', 'Sign in']);
});
await check('phone, signed out on /login: Sign in shows as the current page', async () => {
	await visitor.keyboard.press('Escape');
	await visitor.goto(`${base}/login`);
	const signIn = hdr(visitor).getByRole('link', { name: 'Sign in' });
	assert.equal(await signIn.getAttribute('aria-current'), 'page');
});
await visitor.context().close();

const still = await openAs('admin', phone, { reducedMotion: 'reduce' });
await check('phone, reduced motion: the menu is in place at once', async () => {
	await still.goto(base, { waitUntil: 'networkidle' });
	await menuButton(still).click();
	const running = await still.evaluate(
		() =>
			document.querySelectorAll('.mm, .mm-backdrop').length &&
			[...document.querySelectorAll('.mm, .mm-backdrop')].flatMap((e) => e.getAnimations()).length
	);
	assert.equal(running, 0, 'menu still animates');
	const box = await menu(still).evaluate((e) => {
		const r = e.getBoundingClientRect();
		return { top: r.top, opacity: getComputedStyle(e.closest('.mm') ?? e).opacity };
	});
	const headerBottom = await hdr(still).evaluate((e) => e.getBoundingClientRect().bottom);
	assert.ok(Math.abs(box.top - headerBottom) <= 1, `menu at ${box.top}, not ${headerBottom}`);
	assert.equal(box.opacity, '1');
});
await still.context().close();

const landscape = await openAs('admin', { width: 844, height: 390 });
await check('landscape phone: the last menu item scrolls into view', async () => {
	await landscape.goto(base, { waitUntil: 'networkidle' });
	await openMenu(landscape);
	await menu(landscape).getByRole('button', { name: 'Features' }).click();
	await landscape.waitForTimeout(400);
	await landscape.locator('.mm').evaluate((e) => (e.scrollTop = e.scrollHeight));
	const bottom = await menu(landscape)
		.getByRole('button', { name: 'Sign out' })
		.evaluate((e) => e.getBoundingClientRect().bottom);
	assert.ok(bottom <= 390, `Sign out ends at ${bottom}px, past the 390px screen`);
});
await landscape.context().close();

for (const [width, hasMenu] of [
	[900, true],
	[901, false],
	[1280, false]
]) {
	const p = await openAs('admin', { width, height: 900 });
	await check(`${width} px: Menu button ${hasMenu ? 'shown' : 'hidden'}`, async () => {
		await p.goto(base, { waitUntil: 'networkidle' });
		assert.equal(await menuButton(p).count(), hasMenu ? 1 : 0);
		const nav = hdr(p).getByRole('navigation', { name: 'Main' });
		assert.equal(await nav.count(), hasMenu ? 0 : 1);
	});
	await p.context().close();
}

const nameless = await openAs('noname', { width: 1440, height: 900 });
await check(
	'no display name: header and account avatars both show the email initials',
	async () => {
		await nameless.goto(`${base}/account`, { waitUntil: 'networkidle' });
		assert.equal((await hdr(nameless).locator('.av').innerText()).trim(), 'DL');
		assert.equal((await nameless.locator('.acct-av').innerText()).trim(), 'DL');
	}
);
await nameless.context().close();

const narrow = await openAs('admin', { width: 320, height: 640 });
await check('320 px: header and open menu fit without sideways scroll', async () => {
	await narrow.goto(base, { waitUntil: 'networkidle' });
	await openMenu(narrow);
	const overflow = await narrow.evaluate(() => document.documentElement.scrollWidth > innerWidth);
	assert.equal(overflow, false);
	const right = await menuButton(narrow).evaluate((e) => e.getBoundingClientRect().right);
	assert.ok(right <= 320, `Menu button ends at ${right}`);
});
await narrow.context().close();

await check('no script errors in the browser', async () => {
	assert.deepEqual(consoleErrors, [], consoleErrors.slice(0, 3).join(' || '));
});

await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
