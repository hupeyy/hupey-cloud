// Smoke test for the /demo prototype. Needs `npm run dev` running.
// Usage: node tests/demo-smoke.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
let failures = 0;

async function check(name, fn) {
	try {
		await fn();
		console.log(`ok   ${name}`);
	} catch (err) {
		failures++;
		console.log(`FAIL ${name}: ${err.message.split('\n')[0]}`);
	}
}

async function setRole(role) {
	await page.goto(`${base}/demo`);
	await page
		.getByRole('button', { name: role === 'admin' ? 'Admin' : 'User', exact: true })
		.click();
	await page.waitForLoadState('networkidle');
}

async function shot(name) {
	if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

const heading = () => page.getByRole('heading', { level: 1 });

for (const role of ['user', 'admin']) {
	await check(`${role}: role switch sets the role`, async () => {
		await setRole(role);
		const pressed = page.getByRole('button', {
			name: role === 'admin' ? 'Admin' : 'User',
			exact: true
		});
		assert.equal(await pressed.getAttribute('aria-pressed'), 'true');
	});

	await check(`${role}: home lists the four features`, async () => {
		await page.goto(`${base}/demo`);
		assert.equal(await heading().textContent(), 'Take to the skies');
		for (const f of ['Recipes', 'Gym', 'Minecraft', 'Terraria']) {
			assert.ok(
				await page
					.getByRole('link', { name: new RegExp(f) })
					.first()
					.isVisible(),
				f
			);
		}
		await shot(`${role}-home`);
	});

	await check(`${role}: features dropdown opens, picks, closes on Escape`, async () => {
		await page.goto(`${base}/demo`);
		const toggle = page.getByRole('button', { name: 'Features' });
		await toggle.click();
		assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
		await page.keyboard.press('Escape');
		assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
		await toggle.click();
		await page.locator('#features-menu').getByRole('link', { name: 'Gym' }).click();
		await page.waitForURL('**/demo/features/gym');
		assert.equal(await heading().textContent(), 'Gym');
		assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
	});

	for (const f of ['recipes', 'gym', 'minecraft', 'terraria']) {
		await check(`${role}: feature ${f} shows tool cards`, async () => {
			await page.goto(`${base}/demo/features/${f}`);
			const cards = await page.locator('article.card').count();
			assert.ok(cards >= 2, `only ${cards} cards`);
			const adminBadges = await page.getByText('Admins only').count();
			if (role === 'user') assert.equal(adminBadges, 0, 'user sees admin-only tools');
			await shot(`${role}-feature-${f}`);
		});
	}

	await check(`${role}: containers view matches the role`, async () => {
		await page.goto(`${base}/demo/containers`);
		const table = await page.getByRole('table').count();
		const authentik = await page.getByRole('link', { name: /Authentik admin/ }).count();
		if (role === 'admin') {
			assert.equal(table, 1, 'admin has no table');
			assert.equal(authentik, 1, 'admin has no Authentik link');
			await page.getByRole('button', { name: 'Stop mealie' }).click();
			await page.getByRole('button', { name: 'Stop', exact: true }).click();
			assert.ok(await page.getByText('Sample admin stopped mealie').isVisible());
		} else {
			assert.equal(table, 0, 'user sees the control table');
			assert.equal(authentik, 0, 'user sees the Authentik link');
			assert.ok(await page.getByText('Mealie').first().isVisible());
		}
		await shot(`${role}-containers`);
	});
}

await check('unknown feature is a 404', async () => {
	const res = await page.goto(`${base}/demo/features/nope`);
	assert.equal(res.status(), 404);
});

await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
