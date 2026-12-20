import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULTS,
	isSameSiteModelPath,
	readSettings,
	settingsQuery
} from '../../src/lib/pages/model-preview.js';
import { sitePreviewImageName } from '../../src/lib/preview-file-name.js';

const read = (query) => readSettings(new URLSearchParams(query));

test('no query gives the defaults', () => {
	assert.deepEqual(read(''), DEFAULTS);
});

test('a full query is read back', () => {
	assert.deepEqual(read('model=/models/robot/scene.gltf&rot=35&y=0.2&scale=3.5'), {
		model: '/models/robot/scene.gltf',
		rot: 35,
		y: 0.2,
		scale: 3.5
	});
});

test('settings survive a round trip through the URL', () => {
	const settings = { model: '/models/plane.glb', rot: 270, y: -1.5, scale: 0.5 };
	assert.deepEqual(read(settingsQuery(settings)), settings);
});

test('each bad field falls back to its own default and keeps the good ones', () => {
	const good = { model: '/models/a.glb', rot: 90, y: 0, scale: 1 };
	const cases = [
		['rot', 'abc'],
		['rot', ''],
		['rot', ' '],
		['rot', '-1'],
		['rot', '361'],
		['rot', 'Infinity'],
		['y', '99'],
		['y', '-99'],
		['y', 'NaN'],
		['scale', '0'],
		['scale', '-2'],
		['scale', '1e9'],
		['rot', '0x10'],
		['rot', '1e1'],
		['rot', '10abc'],
		['y', '1.'],
		['model', 'https://evil.example/x.glb']
	];
	for (const [field, bad] of cases) {
		const params = new URLSearchParams(settingsQuery(good));
		params.set(field, bad);
		assert.deepEqual(
			readSettings(params),
			{ ...good, [field]: DEFAULTS[field] },
			`${field}=${bad}`
		);
	}
});

test('limits themselves are accepted', () => {
	assert.equal(read('rot=0').rot, 0);
	assert.equal(read('rot=360').rot, 360);
	assert.equal(read('y=-5').y, -5);
	assert.equal(read('y=3').y, 3);
});

test('values between slider steps snap to the nearest step', () => {
	assert.equal(read('rot=35.5').rot, 36);
	assert.equal(read('y=-1.26').y, -1.3);
	assert.equal(read('scale=.5').scale, 0.5);
});

test('isSameSiteModelPath accepts only local gltf/glb files under /models/', () => {
	const pass = ['/models/hupey-cloud.gltf', '/models/robot/scene.gltf', '/models/plane.glb'];
	const fail = [
		'',
		'/models/',
		'models/a.glb',
		'/models/a.obj',
		'/models/../secrets/a.glb',
		'/models/a.glb?x=1',
		'//evil.example/models/a.glb',
		'https://evil.example/models/a.glb',
		'/models//a.glb',
		'/models/a b.glb',
		'javascript:alert(1)//.glb',
		' /models/a.glb'
	];
	for (const p of pass) assert.equal(isSameSiteModelPath(p), true, p);
	for (const p of fail) assert.equal(isSameSiteModelPath(p), false, JSON.stringify(p));
});

test('sitePreviewImageName matches the preview the site looks for', () => {
	assert.equal(sitePreviewImageName('/models/hupey-cloud.gltf'), 'hupey-cloud.png');
	assert.equal(sitePreviewImageName('/models/plane.glb'), 'plane.png');
	assert.equal(sitePreviewImageName('/models/robot/scene.gltf'), 'robot.png');
});
