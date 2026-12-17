import { appStatus } from '$lib/pages/apps.js';
import { features } from '$lib/pages/features.js';
import { listAppStates } from '$lib/server/docker.js';

export async function load() {
	const states = await listAppStates().catch((err) => {
		console.error('home app states: ', err);
		return null;
	});
	return {
		tiles: features.map((f) => ({ ...f, status: appStatus(states, f.app) })),
		statusError: states ? null : 'Could not reach Docker, so status is unknown.'
	};
}
