import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mealieUserByEmail } from '../../src/lib/mealie-owner.js';

const USERS = [
	{ id: 'u-shared', email: 'importer@hupey.cloud' },
	{ id: 'u-member', email: 'Sam@Example.com' }
];

test('finds the Mealie user with the same email', () => {
	assert.equal(mealieUserByEmail(USERS, 'sam@example.com'), USERS[1]);
});

test('ignores case and spaces around the email', () => {
	assert.equal(mealieUserByEmail(USERS, '  SAM@example.COM '), USERS[1]);
});

test('no Mealie user with that email gives null', () => {
	assert.equal(mealieUserByEmail(USERS, 'new@example.com'), null);
});

test('a blank or missing email never matches, not even a user without an email', () => {
	const users = [...USERS, { id: 'u-blank', email: '' }, { id: 'u-none' }];
	assert.equal(mealieUserByEmail(users, ''), null);
	assert.equal(mealieUserByEmail(users, undefined), null);
});

test('a missing user list gives null', () => {
	assert.equal(mealieUserByEmail(undefined, 'sam@example.com'), null);
});
