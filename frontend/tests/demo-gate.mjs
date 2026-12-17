// Checks that a built server hides /demo unless DEMO_ENABLED=true, and then asks for sign-in.
// Usage: npx vite build && node tests/demo-gate.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const port = 5191;
const base = `http://localhost:${port}`;
const sampleEnv = {
	PORT: String(port),
	ORIGIN: base,
	AUTH_TRUST_HOST: 'true',
	AUTH_SECRET: 'sample-only-sample-only-sample-only',
	AUTH_AUTHENTIK_ID: 'sample',
	AUTH_AUTHENTIK_SECRET: 'sample',
	AUTH_AUTHENTIK_ISSUER: 'http://localhost:9/sample/'
};

async function withServer(extraEnv, run) {
	const server = spawn('node', ['build'], {
		env: { ...process.env, ...sampleEnv, ...extraEnv },
		stdio: 'ignore'
	});
	try {
		for (let i = 0; ; i++) {
			try {
				await fetch(base);
				break;
			} catch {
				if (i > 50) throw new Error('server did not start');
				await new Promise((r) => setTimeout(r, 200));
			}
		}
		await run();
	} finally {
		server.kill();
	}
}

const get = (path) => fetch(base + path, { redirect: 'manual' });
const postRole = () =>
	fetch(`${base}/demo/role`, {
		method: 'POST',
		redirect: 'manual',
		headers: { origin: base, 'content-type': 'application/x-www-form-urlencoded' },
		body: 'role=admin'
	});

await withServer({}, async () => {
	for (const path of ['/demo', '/demo/containers', '/demo/features/recipes']) {
		assert.equal((await get(path)).status, 404, `${path} without the flag`);
	}
	assert.equal((await postRole()).status, 404, 'POST /demo/role without the flag');
});

for (const value of ['false', '1']) {
	await withServer({ DEMO_ENABLED: value }, async () => {
		assert.equal((await get('/demo')).status, 404, `/demo with DEMO_ENABLED=${value}`);
	});
}

await withServer({ DEMO_ENABLED: 'true' }, async () => {
	for (const path of ['/demo', '/demo/containers', '/demo/features/nope']) {
		const res = await get(path);
		assert.equal(res.status, 303, `${path} signed out`);
		assert.equal(
			res.headers.get('location'),
			`/login?redirectTo=${encodeURIComponent(path)}`,
			`${path} goes to sign-in`
		);
	}
	const role = await postRole();
	assert.equal(role.status, 303, 'POST /demo/role signed out');
	assert.match(role.headers.get('location'), /^\/login/);
	assert.doesNotMatch(
		role.headers.get('set-cookie') ?? '',
		/demo_role/,
		'no role cookie signed out'
	);
});

console.log('demo gate: all passed');
