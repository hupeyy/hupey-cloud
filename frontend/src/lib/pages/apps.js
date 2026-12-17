// Every container carries the root compose.yml in its config_files label (apps come in through
// include:), so the service name is what tells the apps apart. A new service needs a line here.
const APP_OF_SERVICE = new Map([
	['authentik-db', 'authentik'],
	['authentik-server', 'authentik'],
	['authentik-worker', 'authentik'],
	['mealie', 'mealie'],
	['mc', 'minecraft'],
	['nginx', 'nginx'],
	['certbot', 'nginx'],
	['gym-api', 'opengym'],
	['gym-web', 'opengym'],
	['pihole', 'pihole'],
	['terraria', 'terraria'],
	['frontend', 'website'],
	['docker-proxy', 'website']
]);

export function appOf(labels) {
	return APP_OF_SERVICE.get(labels?.['com.docker.compose.service']) ?? null;
}

export function appStatus(containers, app) {
	const mine = (containers ?? []).filter((c) => c.app === app);
	if (mine.length === 0) return 'Unknown';
	if (mine.some((c) => c.state !== 'running' && c.state !== 'restarting')) return 'Stopped';
	if (mine.some((c) => c.health === 'unhealthy')) return 'Unhealthy';
	if (mine.some((c) => c.state === 'restarting' || c.health === 'starting')) return 'Starting';
	return 'Running';
}

const HEALTH = /\((healthy|unhealthy|health: starting)\)/;

export function healthOf(status) {
	const found = status?.match(HEALTH)?.[1];
	if (!found) return null;
	return found === 'health: starting' ? 'starting' : found;
}
