import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekRange, mealRows, shoppingRows } from '../../src/lib/pages/mealie-week.js';

const NY = 'America/New_York';

test('weekRange runs Monday to Sunday around the given day', () => {
	const week = { start: '2026-12-14', end: '2026-12-20' };
	assert.deepEqual(weekRange(new Date('2026-12-16T17:00:00Z'), NY), week);
	assert.deepEqual(weekRange(new Date('2026-12-14T05:30:00Z'), NY), week);
	assert.deepEqual(weekRange(new Date('2027-01-01T13:00:00Z'), NY), {
		start: '2026-12-28',
		end: '2027-01-03'
	});
});

test('weekRange uses the given time zone, not the server zone', () => {
	const sundayEveningInNewYork = new Date('2026-12-21T01:30:00Z');
	assert.deepEqual(weekRange(sundayEveningInNewYork, NY), {
		start: '2026-12-14',
		end: '2026-12-20'
	});
	assert.deepEqual(weekRange(sundayEveningInNewYork, 'UTC'), {
		start: '2026-12-21',
		end: '2026-12-27'
	});
});

test('mealRows: one row per entry, ordered by date, recipe name over title', () => {
	const rows = mealRows([
		{ date: '2026-12-16', entryType: 'dinner', title: '', recipe: { name: 'Tacos' } },
		{ date: '2026-12-14', entryType: 'dinner', title: 'Leftovers', recipe: null }
	]);
	assert.deepEqual(rows, [
		['Mon', 'Leftovers'],
		['Wed', 'Tacos']
	]);
});

test('mealRows: empty or missing input gives no rows; an entry with no name is skipped', () => {
	assert.deepEqual(mealRows([]), []);
	assert.deepEqual(mealRows(undefined), []);
	assert.deepEqual(mealRows([{ date: '2026-12-14', title: '  ', recipe: null }]), []);
});

test('shoppingRows: unchecked items only, quantity and name from display fields', () => {
	const rows = shoppingRows({
		listItems: [
			{ checked: false, quantity: 2, unit: null, food: { name: 'Lemons' }, note: '' },
			{ checked: true, quantity: 1, food: { name: 'Milk' } },
			{ checked: false, quantity: 1, unit: { name: 'bag' }, food: { name: 'Orzo' } },
			{ checked: false, quantity: 0, food: null, note: 'Birthday candles' }
		]
	});
	assert.deepEqual(rows, [
		['2', 'Lemons'],
		['1 bag', 'Orzo'],
		['', 'Birthday candles']
	]);
});

test('shoppingRows: no list gives no rows', () => {
	assert.deepEqual(shoppingRows(null), []);
	assert.deepEqual(shoppingRows({}), []);
});

test('shoppingRows: rounds float quantities and drops the amount on note-only items', () => {
	const list = {
		listItems: [
			{
				checked: false,
				quantity: 0.3333333333333333,
				unit: { name: 'cup' },
				food: { name: 'flour' }
			},
			{ checked: false, quantity: 1, note: 'milk' },
			{ checked: false, quantity: 2.5, food: { name: 'eggs' } }
		]
	};
	assert.deepEqual(shoppingRows(list), [
		['0.33 cup', 'flour'],
		['', 'milk'],
		['2.5', 'eggs']
	]);
});

test('shoppingRows: keeps a typed quantity on unlinked items and tiny amounts', () => {
	const list = {
		listItems: [
			{ checked: false, quantity: 2, unit: { name: 'can' }, note: 'tomatoes' },
			{ checked: false, quantity: 3, note: 'limes' },
			{ checked: false, quantity: 0.004, unit: { name: 'kg' }, food: { name: 'saffron' } }
		]
	};
	assert.deepEqual(shoppingRows(list), [
		['2 can', 'tomatoes'],
		['3', 'limes'],
		['0.004 kg', 'saffron']
	]);
});
