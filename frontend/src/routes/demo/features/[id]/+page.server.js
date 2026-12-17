import { error } from '@sveltejs/kit';
import { findFeature, toolsFor } from '$lib/demo/features.js';

export async function load({ params, parent }) {
	const feature = findFeature(params.id);
	if (!feature) error(404, 'No such feature');
	const { isAdmin } = await parent();
	return { feature: { ...feature, tools: toolsFor(feature, isAdmin) } };
}
