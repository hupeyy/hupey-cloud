import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cachedFor } from '../../src/lib/cache.js';

function counter(results) {
	const fn = async () => {
		fn.calls++;
		const next = results.shift();
		if (next instanceof Error) throw next;
		return next;
	};
	fn.calls = 0;
	return fn;
}

test('cachedFor reuses a result within the time limit and reloads after it', async () => {
	let now = 0;
	const load = counter(['a', 'b']);
	const get = cachedFor(10_000, load, () => now);
	assert.equal(await get(), 'a');
	now = 9_999;
	assert.equal(await get(), 'a');
	now = 10_000;
	assert.equal(await get(), 'b');
	assert.equal(load.calls, 2);
});

test('cachedFor shares one call between requests that arrive together', async () => {
	const load = counter(['a']);
	const get = cachedFor(10_000, load, () => 0);
	assert.deepEqual(await Promise.all([get(), get()]), ['a', 'a']);
	assert.equal(load.calls, 1);
});

test('cachedFor does not keep a failure', async () => {
	const load = counter([new Error('down'), 'a']);
	const get = cachedFor(10_000, load, () => 0);
	await assert.rejects(get(), /down/);
	assert.equal(await get(), 'a');
});
