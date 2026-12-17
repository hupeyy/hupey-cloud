import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	containerSummary,
	demuxDockerLogs,
	isContainerName,
	isLocked,
	lastLines,
	uptime
} from '../../src/lib/pages/containers.js';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const ago = (ms) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

test('uptime shows the two largest units', () => {
	assert.equal(uptime(ago(6 * DAY + 2 * HOUR + 5 * MIN), NOW), '6d 2h');
	assert.equal(uptime(ago(3 * HOUR + 4 * MIN), NOW), '3h 4m');
	assert.equal(uptime(ago(4 * MIN + 30_000), NOW), '4m');
	assert.equal(uptime(ago(20_000), NOW), '0m');
});

test('uptime is null for a stopped container or a bad date', () => {
	assert.equal(uptime(null, NOW), null);
	assert.equal(uptime('0001-01-01T00:00:00Z', NOW), null);
	assert.equal(uptime('not a date', NOW), null);
});

test('isLocked marks the services that sign-in or this page need', () => {
	for (const s of ['authentik-server', 'authentik-worker', 'authentik-db', 'nginx'])
		assert.equal(isLocked(s), true, s);
	for (const s of ['frontend', 'docker-proxy']) assert.equal(isLocked(s), true, s);
	for (const s of ['mealie', 'mc', 'certbot', 'gym-api', undefined, null])
		assert.equal(isLocked(s), false, String(s));
});

test('isContainerName accepts Docker names and refuses anything that changes the API path', () => {
	for (const ok of ['mealie', 'gym-api', 'hupey_cloud-mc-1', 'a.b', 'A1']) {
		assert.equal(isContainerName(ok), true, ok);
	}
	const bad = ['', ' mealie', 'mealie ', '../json', 'a/b', 'a?x=1', 'a#b', '.hidden', '-x', 'a%2F'];
	for (const b of [...bad, 'x'.repeat(129), null, undefined, 42]) {
		assert.equal(isContainerName(b), false, String(b));
	}
});

test('containerSummary counts running, apps, memory and what to check', () => {
	const rows = [
		{ name: 'mealie', app: 'mealie', state: 'running', memory: 100 },
		{ name: 'mc', app: 'minecraft', state: 'running', memory: 300 },
		{ name: 'certbot', app: 'nginx', state: 'exited', memory: null },
		{ name: 'nginx', app: 'nginx', state: 'running', memory: null },
		{ name: 'stray', app: null, state: 'restarting', memory: 5 }
	];
	assert.deepEqual(containerSummary(rows), {
		running: 3,
		total: 5,
		apps: 3,
		memory: 405,
		toCheck: ['certbot exited', 'stray restarting']
	});
});

test('containerSummary of no containers', () => {
	assert.deepEqual(containerSummary([]), {
		running: 0,
		total: 0,
		apps: 0,
		memory: 0,
		toCheck: []
	});
});

// Docker frames non-TTY logs: 1 byte stream, 3 zero bytes, 4 byte big-endian length, payload.
function frame(stream, text) {
	const body = Buffer.from(text, 'utf8');
	const head = Buffer.alloc(8);
	head[0] = stream;
	head.writeUInt32BE(body.length, 4);
	return Buffer.concat([head, body]);
}

test('demuxDockerLogs joins stdout and stderr frames in order', () => {
	const bytes = Buffer.concat([frame(1, 'one\n'), frame(2, 'two\n'), frame(1, 'three\n')]);
	assert.equal(demuxDockerLogs(bytes), 'one\ntwo\nthree\n');
});

test('demuxDockerLogs keeps a multi-byte character split across frames', () => {
	const euro = Buffer.from('€', 'utf8');
	const a = Buffer.concat([Buffer.from([1, 0, 0, 0, 0, 0, 0, 1]), euro.subarray(0, 1)]);
	const b = Buffer.concat([Buffer.from([1, 0, 0, 0, 0, 0, 0, 2]), euro.subarray(1)]);
	assert.equal(demuxDockerLogs(Buffer.concat([a, b])), '€');
});

test('demuxDockerLogs reads a TTY container as plain text', () => {
	assert.equal(demuxDockerLogs(Buffer.from('plain\nlog\n')), 'plain\nlog\n');
});

test('demuxDockerLogs stops at a cut-off last frame', () => {
	const cut = frame(1, 'second line\n').subarray(0, 12);
	assert.equal(demuxDockerLogs(Buffer.concat([frame(1, 'first\n'), cut])), 'first\n');
	assert.equal(demuxDockerLogs(Buffer.alloc(0)), '');
	assert.equal(demuxDockerLogs(Buffer.from([1, 0, 0])), '');
});

test('lastLines keeps the last n lines and drops colour codes', () => {
	const text = Array.from({ length: 150 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
	const kept = lastLines(text, 100).split('\n');
	assert.equal(kept.length, 100);
	assert.equal(kept[0], 'line 51');
	assert.equal(kept[99], 'line 150');
	assert.equal(lastLines('\u001b[32mINFO\u001b[0m ready\r\n', 100), 'INFO ready');
	assert.equal(lastLines('', 100), '');
});
