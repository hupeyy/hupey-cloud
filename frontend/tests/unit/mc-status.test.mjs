import { test } from 'node:test';
import assert from 'node:assert/strict';
import { varint, handshake, readStatus, onlineLine } from '../../src/lib/pages/mc-status.js';

// A status response frame: length, packet id 0, string length, JSON.
function frame(json) {
	const body = Buffer.from(json, 'utf8');
	const payload = Buffer.concat([varint(0), varint(body.length), body]);
	return Buffer.concat([varint(payload.length), payload]);
}

test('varint encodes like the Minecraft protocol', () => {
	assert.deepEqual([...varint(0)], [0]);
	assert.deepEqual([...varint(127)], [0x7f]);
	assert.deepEqual([...varint(128)], [0x80, 0x01]);
	assert.deepEqual([...varint(25565)], [0xdd, 0xc7, 0x01]);
});

test('handshake asks for status (next state 1) for the given host and port', () => {
	const h = handshake('mc', 25565);
	// Last packet is the status request: length 1, id 0.
	assert.deepEqual([...h.subarray(-2)], [1, 0]);
	assert.ok(h.includes(Buffer.from('mc')));
	assert.ok(h.includes(Buffer.from([0x63, 0xdd])), 'port big-endian');
});

test('readStatus returns players online, max and sample names', () => {
	const buf = frame(
		JSON.stringify({ players: { online: 2, max: 10, sample: [{ name: 'a' }, { name: 'b' }] } })
	);
	assert.deepEqual(readStatus(buf), { online: 2, max: 10, names: ['a', 'b'] });
});

test('readStatus: no sample list gives no names', () => {
	assert.deepEqual(readStatus(frame('{"players":{"online":0,"max":20}}')), {
		online: 0,
		max: 20,
		names: []
	});
});

test('readStatus returns null while the frame is incomplete', () => {
	const buf = frame('{"players":{"online":0,"max":20}}');
	assert.equal(readStatus(buf.subarray(0, buf.length - 3)), null);
	assert.equal(readStatus(Buffer.alloc(0)), null);
});

test('readStatus throws on a malformed reply', () => {
	assert.throws(() => readStatus(frame('not json')));
	assert.throws(() => readStatus(frame('{"version":{}}')));
	const wrongId = Buffer.concat([varint(2), varint(5), varint(0)]);
	assert.throws(() => readStatus(wrongId));
});

test('readStatus caps names so a huge sample list cannot flood the page', () => {
	const sample = Array.from({ length: 50 }, (_, i) => ({ name: `p${i}` }));
	const r = readStatus(frame(JSON.stringify({ players: { online: 50, max: 50, sample } })));
	assert.equal(r.names.length, 12);
});

test('readStatus: a reply without a numeric max gives max null', () => {
	const status = readStatus(frame(JSON.stringify({ players: { online: 2 } })));
	assert.equal(status.max, null);
});

test('onlineLine says how many play, with the max only when known', () => {
	assert.equal(onlineLine({ online: 2, max: 20 }), '2 of 20 players.');
	assert.equal(onlineLine({ online: 1, max: null }), '1 player online.');
	assert.equal(onlineLine({ online: 0, max: null }), '0 players online.');
});
