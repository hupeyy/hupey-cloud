const CONFIG_FILES = 'com.docker.compose.project.config_files';
const APP_FOLDER = /\/apps\/([a-z0-9-]+)\/compose\.yml(?:,|$)/;

export function appOf(labels) {
	return labels?.[CONFIG_FILES]?.match(APP_FOLDER)?.[1] ?? null;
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
