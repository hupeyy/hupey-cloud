import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialsOf } from '../../src/lib/initials.js';

test('two initials from the name', () => {
	assert.equal(initialsOf({ name: 'Dev admin', email: 'dev@localhost' }), 'DA');
});

test('an empty name falls back to the email', () => {
	assert.equal(initialsOf({ name: '', email: 'dev@localhost' }), 'DL');
});

test('no name and no email gives a question mark', () => {
	assert.equal(initialsOf({}), '?');
});
