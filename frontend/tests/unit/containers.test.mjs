import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	byApp,
	containerSummary,
	demuxDockerLogs,
	isContainerName,
	isLocked,
	lastLines,
	logsError,
	rowStatus,
	uptime
} from '../../src/lib/pages/containers.js';
import { frame } from '../lib/docker-frame.mjs';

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

test('rowStatus gives one text and tone per container state', () => {
	const cases = [
		[
			{ state: 'running', health: null },
			{ text: 'running', tone: null }
		],
		[
			{ state: 'running', health: 'healthy' },
			{ text: 'running', tone: null }
		],
		[
			{ state: 'running', health: 'unhealthy' },
			{ text: 'unhealthy', tone: 'bad' }
		],
		[
			{ state: 'running', health: 'starting' },
			{ text: 'starting', tone: 'wait' }
		],
		[
			{ state: 'exited', exitCode: 0 },
			{ text: 'exited (0)', tone: 'bad' }
		],
		[
			{ state: 'exited', exitCode: null },
			{ text: 'exited', tone: 'bad' }
		],
		[
			{ state: 'dead', exitCode: 137 },
			{ text: 'dead (137)', tone: 'bad' }
		],
		[{ state: 'restarting' }, { text: 'restarting', tone: 'wait' }],
		[{ state: 'paused' }, { text: 'paused', tone: 'wait' }],
		[{ state: 'created' }, { text: 'created', tone: 'wait' }]
	];
	for (const [row, want] of cases) assert.deepEqual(rowStatus(row), want, JSON.stringify(row));
});

test('containerSummary counts running, apps, memory and what to check', () => {
	const rows = [
		{
			name: 'Mealie',
			container: 'mealie',
			app: 'mealie',
			state: 'running',
			health: 'unhealthy',
			memory: 100
		},
		{ name: 'Minecraft', container: 'mc', app: 'minecraft', state: 'running', memory: 300 },
		{
			name: 'certbot',
			container: 'certbot',
			app: 'nginx',
			state: 'exited',
			exitCode: 1,
			memory: null
		},
		{ name: 'nginx', container: 'nginx', app: 'nginx', state: 'running', memory: null },
		{ name: 'stray', container: 'stray', app: null, state: 'paused', memory: 5 }
	];
	assert.deepEqual(containerSummary(rows), {
		running: 3,
		total: 5,
		apps: 3,
		memory: 405,
		memoryMissing: 1,
		toCheck: ['mealie unhealthy', 'certbot exited (1)', 'stray paused']
	});
});

test('containerSummary memory is unknown when no container reports it', () => {
	const rows = [
		{ container: 'a', state: 'running', memory: null },
		{ container: 'b', state: 'running', memory: null }
	];
	assert.equal(containerSummary(rows).memory, null);
	assert.equal(containerSummary(rows).memoryMissing, 2);
});

test('containerSummary of no containers', () => {
	assert.deepEqual(containerSummary([]), {
		running: 0,
		total: 0,
		apps: 0,
		memory: null,
		memoryMissing: 0,
		toCheck: []
	});
});

test('byApp sorts by app, then container, with app-less rows last', () => {
	const rows = [
		{ app: null, container: 'stray' },
		{ app: 'opengym', container: 'opengym-web' },
		{ app: 'mealie', container: 'mealie' },
		{ app: 'opengym', container: 'opengym-api' }
	];
	assert.deepEqual(
		rows.toSorted(byApp).map((c) => c.container),
		['mealie', 'opengym-api', 'opengym-web', 'stray']
	);
});

test('logsError names the real cause of a failed logs request', () => {
	assert.match(logsError(401), /sign in/i);
	assert.match(logsError(403), /admin/i);
	assert.equal(logsError(404), 'That container is gone.');
	assert.equal(logsError(502), 'Could not reach Docker.');
	assert.equal(logsError(500), 'Could not reach Docker.');
});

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
});

test('demuxDockerLogs keeps a short TTY log that starts with a low byte', () => {
	assert.equal(demuxDockerLogs(Buffer.from([2, 0x68, 0x69])), '\x02hi');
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
