import { appStatus } from '$lib/pages/apps.js';
import { features } from '$lib/pages/features.js';
import { appStatesForPage } from '$lib/server/docker.js';

export async function load() {
	const { states, statusError } = await appStatesForPage('home');
	return {
		tiles: features.map((f) => ({ ...f, status: appStatus(states, f.app) })),
		statusError
	};
}
