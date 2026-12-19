import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerIdFor } from '../../src/lib/mealie-owner.js';

const USERS = [
	{ id: 'u-shared', email: 'importer@hupey.cloud' },
	{ id: 'u-member', email: 'Sam@Example.com' }
];

test('finds the Mealie user with the same email', () => {
	assert.equal(ownerIdFor(USERS, 'sam@example.com'), 'u-member');
});

test('ignores case and spaces around the email', () => {
	assert.equal(ownerIdFor(USERS, '  SAM@example.COM '), 'u-member');
});

test('no Mealie user with that email gives null', () => {
	assert.equal(ownerIdFor(USERS, 'new@example.com'), null);
});

test('a blank or missing email never matches, not even a user without an email', () => {
	const users = [...USERS, { id: 'u-blank', email: '' }, { id: 'u-none' }];
	assert.equal(ownerIdFor(users, ''), null);
	assert.equal(ownerIdFor(users, undefined), null);
});

test('a missing user list gives null', () => {
	assert.equal(ownerIdFor(undefined, 'sam@example.com'), null);
});
