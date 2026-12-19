import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorCopy } from '../../src/lib/pages/error-copy.js';

test('404 says nothing is here, with the red shadow', () => {
	assert.deepEqual(errorCopy(404), {
		code: '404',
		title: 'Nothing here',
		body: 'That page does not exist, or it moved. Check the link or go back home.',
		shadow: 'bad'
	});
});

test('403 says admins only, with the yellow shadow', () => {
	assert.deepEqual(errorCopy(403), {
		code: '403',
		title: 'Admins only',
		body: 'This page is for hupey.cloud admins. Ask Alex if you need access.',
		shadow: 'warn'
	});
});

test('any other status keeps its own code and says something broke', () => {
	for (const status of [500, 502, 400]) {
		const copy = errorCopy(status);
		assert.equal(copy.code, String(status));
		assert.equal(copy.title, 'Something broke');
		assert.equal(copy.shadow, 'violet');
	}
});

test('a missing status is treated as 500', () => {
	assert.equal(errorCopy(undefined).code, '500');
});
