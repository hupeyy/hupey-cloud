// Smoke test for the /demo prototype. Needs `npm run dev` running.
// Clicks every control in both roles and both themes, and checks text contrast on each screen.
// Usage: node tests/demo-smoke.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
const page = await context.newPage();
const consoleErrors = [];
page.on('pageerror', (err) => consoleErrors.push(err.message));
page.on('console', (m) => {
	const expected404 = m.location().url.endsWith('/demo/features/nope');
	if (m.type() === 'error' && !expected404) consoleErrors.push(m.text());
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

const pressed = (group, name) =>
	page.getByRole('group', { name: group }).getByRole('button', { name, exact: true });

async function choose(group, name) {
	await pressed(group, name).click();
	await page.waitForLoadState('networkidle');
	assert.equal(await pressed(group, name).getAttribute('aria-pressed'), 'true', `${group} ${name}`);
}

async function shot(name) {
	if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

// WCAG contrast of every visible text node against the first opaque background behind it.
// Large text (24px, or 18.66px bold) needs 3:1, the rest 4.5:1.
async function contrastProblems() {
	return page.evaluate(() => {
		const parse = (c) => {
			const m = c.match(/rgba?\(([^)]+)\)/);
			if (!m) return null;
			const [r, g, b, a = 1] = m[1]
				.split(/[\s,/]+/)
				.filter(Boolean)
				.map(Number);
			return { r, g, b, a };
		};
		const lum = ({ r, g, b }) => {
			const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
			return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
		};
		const bgOf = (el) => {
			for (let e = el; e; e = e.parentElement) {
				const c = parse(getComputedStyle(e).backgroundColor);
				if (c && c.a > 0.5) return c;
			}
			return { r: 255, g: 255, b: 255, a: 1 };
		};
		const out = [];
		const walker = document.createTreeWalker(document.querySelector('.hb'), NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const text = n.textContent.trim();
			const el = n.parentElement;
			if (!text || !el.checkVisibility() || el.closest('[aria-hidden="true"]')) continue;
			const cs = getComputedStyle(el);
			if (el.matches(':disabled')) continue;
			const fg = parse(cs.color);
			const bg = bgOf(el);
			const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
			const ratio = (a + 0.05) / (b + 0.05);
			const size = parseFloat(cs.fontSize);
			const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
			if (ratio < (large ? 3 : 4.5)) out.push(`"${text.slice(0, 30)}" ${ratio.toFixed(2)}:1`);
		}
		return [...new Set(out)];
	});
}

async function looksRight(label) {
	const problems = await contrastProblems();
	assert.deepEqual(problems, [], `${label} low contrast: ${problems.join('; ')}`);
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
	assert.equal(overflow, false, `${label} scrolls sideways`);
}

const heading = () => page.getByRole('heading', { level: 1 });

for (const theme of ['Light', 'Dark']) {
	for (const role of ['User', 'Admin']) {
		const tag = `${theme.toLowerCase()}-${role.toLowerCase()}`;

		await check(`${tag}: theme and role switches`, async () => {
			await page.goto(`${base}/demo`);
			await choose('Theme', theme);
			await choose('View as', role);
			const bg = await page.locator('.hb').evaluate((e) => getComputedStyle(e).backgroundColor);
			assert.equal(bg, theme === 'Dark' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)');
		});

		await check(`${tag}: home`, async () => {
			await page.goto(`${base}/demo`);
			assert.equal(await heading().textContent(), 'Take to the skies');
			for (const f of ['Recipes', 'Gym', 'Minecraft', 'Terraria']) {
				await page
					.getByRole('link', { name: new RegExp(f) })
					.first()
					.waitFor();
			}
			await looksRight('home');
			await shot(`${tag}-home`);
		});

		await check(`${tag}: features menu`, async () => {
			await page.goto(`${base}/demo`);
			const toggle = page.getByRole('button', { name: 'Features' });
			await toggle.click();
			assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
			await page.locator('#features-menu .mi').first().hover();
			await looksRight('open menu');
			await shot(`${tag}-menu`);
			await page.keyboard.press('Escape');
			assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
			assert.ok(await toggle.evaluate((e) => e === document.activeElement), 'focus back on toggle');
			await toggle.click();
			await page.locator('#features-menu').getByRole('link', { name: 'Gym' }).click();
			await page.waitForURL('**/demo/features/gym');
			assert.equal(await heading().textContent(), 'Gym');
			assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
		});

		for (const f of ['recipes', 'gym', 'minecraft', 'terraria']) {
			await check(`${tag}: feature ${f}, every tool`, async () => {
				await page.goto(`${base}/demo/features/${f}`);
				const cards = page.locator('article.card');
				assert.ok((await cards.count()) >= 2, 'too few cards');
				const adminBadges = await page.getByText('Admins only').count();
				if (role === 'User') assert.equal(adminBadges, 0, 'user sees admin-only tools');
				else assert.equal(await page.getByText('Room for the next tool').count(), 1);
				for (const form of await page.locator('article form').all()) {
					await form
						.locator('input')
						.fill(f === 'recipes' ? 'https://recipes.example.com/soup' : 'Squat 60 kg x 5');
					await form.getByRole('button').click();
				}
				for (const b of await page.locator('article > button.btn').all()) await b.click();
				for (const b of await page.getByRole('button', { name: 'Copy' }).all()) {
					await b.click();
					await page.getByRole('button', { name: 'Copied' }).first().waitFor();
				}
				for (const code of await page.locator('.copy code').all()) {
					const lines = await code.evaluate((e) =>
						Math.round(
							e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || '20')
						)
					);
					assert.ok(lines <= 2, 'copy value wraps');
					assert.equal(
						await code.evaluate((e) => e.scrollWidth <= e.clientWidth),
						true,
						'copy value is cut off'
					);
				}
				const expected = await page.locator('article form, article > button.btn').count();
				assert.equal(await page.getByRole('status').count(), expected, 'a tool gave no result');
				await looksRight(f);
				await shot(`${tag}-feature-${f}`);
			});
		}

		await check(`${tag}: containers, every control`, async () => {
			await page.goto(`${base}/demo/containers`);
			const tables = await page.getByRole('table').count();
			const authentik = await page.getByRole('link', { name: /Authentik admin/ }).count();
			if (role === 'User') {
				assert.equal(tables, 0, 'user sees the control table');
				assert.equal(authentik, 0, 'user sees the Authentik link');
				await looksRight('user containers');
				await shot(`${tag}-containers`);
				return;
			}
			assert.equal(tables, 1);
			assert.equal(authentik, 1);
			await looksRight('admin containers');
			await shot(`${tag}-containers`);
			const stopIcon = page.getByRole('button', { name: 'Stop mealie', exact: true });
			assert.equal(
				await stopIcon.evaluate((e) => getComputedStyle(e).backgroundColor),
				'rgb(255, 45, 45)'
			);
			await page.getByRole('button', { name: 'Stop mealie', exact: true }).click();
			await looksRight('stop confirm');
			await page.getByRole('button', { name: 'Cancel' }).click();
			await page.getByRole('button', { name: 'Stop mealie', exact: true }).click();
			const red = 'rgb(255, 45, 45)';
			const bgOf = (l) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
			assert.equal(await bgOf(page.getByRole('button', { name: 'Stop', exact: true })), red);
			await page.getByRole('button', { name: 'Stop', exact: true }).click();
			await page.getByText('Sample admin stopped mealie').waitFor();
			await page.getByRole('button', { name: 'Start mealie', exact: true }).click();
			await looksRight('busy');
			await page.getByText('Sample admin started mealie').waitFor();
			await page.getByRole('button', { name: 'Restart pihole' }).click();
			await page.getByText('Sample admin restarted pihole').waitFor();
			await page.getByRole('button', { name: 'Update gym-web' }).click();
			await page.getByText('Sample admin updated gym-web').waitFor();
			await page.getByRole('button', { name: 'Logs for mc' }).click();
			await page.getByRole('region', { name: 'Logs for mc' }).waitFor();
			await looksRight('logs');
			await shot(`${tag}-containers-actions`);
			await page.getByRole('button', { name: 'Close' }).click();
			assert.equal(await page.getByRole('region', { name: 'Logs for mc' }).count(), 0);
			assert.equal(
				await page.getByRole('button', { name: 'Stop authentik-server' }).count(),
				0,
				'locked'
			);
		});
	}
}

await check('Auto theme follows the OS setting', async () => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto(`${base}/demo`);
	await choose('Theme', 'Auto');
	const bg = await page.locator('.hb').evaluate((e) => getComputedStyle(e).backgroundColor);
	assert.equal(bg, 'rgb(0, 0, 0)');
	await page.emulateMedia({ colorScheme: 'light' });
});

await check('unknown feature is a 404', async () => {
	const res = await page.goto(`${base}/demo/features/nope`);
	assert.equal(res.status(), 404);
});

await check('no script errors in the browser', async () => {
	assert.deepEqual(consoleErrors, [], consoleErrors.slice(0, 3).join(' || '));
});

await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
