import { error, redirect } from '@sveltejs/kit';
import { appStatus } from '$lib/pages/apps.js';
import { findFeature } from '$lib/pages/features.js';
import { listAppStates } from '$lib/server/docker.js';
import { toolsFor } from '$lib/server/feature-tools.js';

export async function load({ params, parent, url }) {
	const { session } = await parent();
	if (!session?.user) redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname)}`);
	const feature = findFeature(params.id);
	if (!feature) error(404, 'No such feature');

	const [states, tools] = await Promise.all([
		listAppStates().catch((err) => {
			console.error('feature app states: ', err);
			return null;
		}),
		toolsFor(feature, { isAdmin: Boolean(session.user.isAdmin) })
	]);
	return { feature: { ...feature, status: appStatus(states, feature.app), tools } };
}
