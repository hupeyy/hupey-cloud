import { error } from '@sveltejs/kit';
import { requireUser } from '$lib/server/require-user.js';

export async function load(event) {
	const session = await requireUser(event);
	if (!session.user.isAdmin) error(403, 'Admins only');
}
