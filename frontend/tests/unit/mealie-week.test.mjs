import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekRange, mealRows, shoppingRows } from '../../src/lib/pages/mealie-week.js';

test('weekRange runs Monday to Sunday around the given day', () => {
	assert.deepEqual(weekRange(new Date('2026-12-16T12:00:00')), {
		start: '2026-12-14',
		end: '2026-12-20'
	});
	assert.deepEqual(weekRange(new Date('2026-12-20T23:00:00')), {
		start: '2026-12-14',
		end: '2026-12-20'
	});
	assert.deepEqual(weekRange(new Date('2026-12-14T00:30:00')), {
		start: '2026-12-14',
		end: '2026-12-20'
	});
	assert.deepEqual(weekRange(new Date('2027-01-01T08:00:00')), {
		start: '2026-12-28',
		end: '2027-01-03'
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
