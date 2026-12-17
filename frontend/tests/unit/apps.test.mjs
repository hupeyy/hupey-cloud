import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appOf, appStatus, healthOf } from '../../src/lib/pages/apps.js';

const svc = (service) => ({
	'com.docker.compose.project.config_files': '/srv/hupey-cloud/compose.yml',
	'com.docker.compose.service': service
});

test('appOf maps the compose service to its apps folder', () => {
	assert.equal(appOf(svc('mealie')), 'mealie');
	assert.equal(appOf(svc('gym-api')), 'opengym');
	assert.equal(appOf(svc('gym-web')), 'opengym');
	assert.equal(appOf(svc('mc')), 'minecraft');
	assert.equal(appOf(svc('terraria')), 'terraria');
	assert.equal(appOf(svc('authentik-worker')), 'authentik');
});

test('appOf returns null for an unknown service or no labels', () => {
	assert.equal(appOf(svc('something-else')), null);
	assert.equal(appOf(svc('constructor')), null);
	assert.equal(appOf({}), null);
	assert.equal(appOf(undefined), null);
});

const c = (app, state, health = null) => ({ app, state, health });

test('appStatus: every container running and healthy is Running', () => {
	assert.equal(appStatus([c('mealie', 'running'), c('mc', 'running')], 'mealie'), 'Running');
});

test('appStatus: a container starting or unhealthy check pending is Starting', () => {
	assert.equal(appStatus([c('terraria', 'running', 'starting')], 'terraria'), 'Starting');
	assert.equal(appStatus([c('terraria', 'restarting')], 'terraria'), 'Starting');
});

test('appStatus: unhealthy wins over running', () => {
	assert.equal(
		appStatus([c('opengym', 'running'), c('opengym', 'running', 'unhealthy')], 'opengym'),
		'Unhealthy'
	);
});

test('appStatus: any container exited or created is Stopped', () => {
	assert.equal(appStatus([c('opengym', 'running'), c('opengym', 'exited')], 'opengym'), 'Stopped');
});

test('appStatus: no containers for the app, or no data, is Unknown', () => {
	assert.equal(appStatus([c('mealie', 'running')], 'terraria'), 'Unknown');
	assert.equal(appStatus(null, 'terraria'), 'Unknown');
});

test('healthOf reads the health check from the Docker list Status text', () => {
	const cases = [
		['Up 2 hours (healthy)', 'healthy'],
		['Up 3 seconds (health: starting)', 'starting'],
		['Up 5 minutes (unhealthy)', 'unhealthy'],
		['Up 6 days', null],
		['Exited (0) 2 hours ago', null],
		['', null],
		[undefined, null]
	];
	for (const [status, want] of cases) assert.equal(healthOf(status), want, status);
});
