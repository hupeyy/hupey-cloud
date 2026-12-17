export { MEMORY_SCALE } from '../pages/containers.js';

// Sample container data for the /demo prototype, shaped after compose.yml. Made up values.

const MB = 1024 * 1024;

// locked: stopping it here would cut off sign-in or this page.
export const containers = [
	{
		app: 'authentik',
		name: 'authentik-server',
		state: 'running',
		up: '6d 2h',
		mem: 410 * MB,
		locked: true
	},
	{
		app: 'authentik',
		name: 'authentik-worker',
		state: 'running',
		up: '6d 2h',
		mem: 320 * MB,
		locked: true
	},
	{
		app: 'authentik',
		name: 'authentik-db',
		state: 'running',
		up: '6d 2h',
		mem: 95 * MB,
		locked: true
	},
	{ app: 'mealie', name: 'mealie', state: 'running', up: '6d 2h', mem: 380 * MB, update: true },
	{ app: 'minecraft', name: 'mc', state: 'running', up: '2d 5h', mem: 1450 * MB },
	{ app: 'nginx', name: 'nginx', state: 'running', up: '6d 2h', mem: 12 * MB, locked: true },
	{ app: 'nginx', name: 'certbot', state: 'exited', up: null, mem: null },
	{ app: 'opengym', name: 'gym-api', state: 'running', up: '6d 2h', mem: 140 * MB },
	{ app: 'opengym', name: 'gym-web', state: 'running', up: '6d 2h', mem: 30 * MB, update: true },
	{ app: 'pihole', name: 'pihole', state: 'running', up: '6d 2h', mem: 60 * MB },
	{ app: 'terraria', name: 'terraria', state: 'starting', up: '4m', mem: 210 * MB },
	{ app: 'website', name: 'frontend', state: 'running', up: '1d 3h', mem: 90 * MB, locked: true },
	{ app: 'website', name: 'docker-proxy', state: 'running', up: '6d 2h', mem: 8 * MB, locked: true }
];

// What a signed-in user sees: one card per app they use.
export const apps = [
	{ label: 'Recipes', app: 'mealie' },
	{ label: 'Gym', app: 'opengym' },
	{ label: 'Minecraft', app: 'minecraft' },
	{ label: 'Terraria', app: 'terraria' },
	{ label: 'Sign-in', app: 'authentik' },
	{ label: 'Ad blocking', app: 'pihole' }
];

export const recentActions = [
	{ who: 'Sample admin', what: 'restarted gym-api', when: 'yesterday 21:14' },
	{ who: 'Sample admin', what: 'updated mealie', when: 'Mon 09:02' }
];

export const sampleLog = (name) =>
	[
		`[sample] ${name} starting`,
		`[sample] ${name} config loaded`,
		`[sample] ${name} listening`,
		`[sample] ${name} health check ok`
	].join('\n');

export const HOST_MEMORY = '8 GB';
