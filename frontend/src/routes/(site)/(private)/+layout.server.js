import { requireUser } from '$lib/server/require-user.js';

export async function load(event) {
	return { session: await requireUser(event) };
}
