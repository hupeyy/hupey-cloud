import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRedirect } from '@sveltejs/kit';
import { requireUser } from '../../src/lib/server/require-user.js';

const eventFor = (session, url = 'http://localhost/account') => ({
	url: new URL(url),
	locals: { auth: async () => session }
});

async function redirectOf(event) {
	try {
		await requireUser(event);
	} catch (err) {
		if (isRedirect(err)) return err;
		throw err;
	}
	assert.fail('expected a redirect');
}

test('requireUser returns the session of a signed-in user', async () => {
	const session = { user: { name: 'Sam Rivera' } };
	assert.equal(await requireUser(eventFor(session)), session);
});

test('requireUser sends a visitor with no session to /login with the path and query', async () => {
	const r = await redirectOf(eventFor(null, 'http://localhost/recipes/import?url=a%26b'));
	assert.equal(r.status, 303);
	assert.equal(r.location, '/login?redirectTo=%2Frecipes%2Fimport%3Furl%3Da%2526b');
});

test('requireUser treats a session with no user as signed out', async () => {
	const r = await redirectOf(eventFor({ expires: '2099-01-01' }));
	assert.equal(r.location, '/login?redirectTo=%2Faccount');
});
