import { error, text } from '@sveltejs/kit';
import { containerLogs } from '$lib/server/docker.js';

// Logs can hold secrets a service prints, so they are for admins only and never cached.
export async function GET({ locals, params }) {
	const session = await locals.auth();
	if (!session?.user) error(401, 'Sign in first');
	if (!session.user.isAdmin) error(403, 'Admins only');

	try {
		const logs = await containerLogs(params.name);
		return text(logs, {
			headers: {
				'cache-control': 'no-store',
				'content-type': 'text/plain; charset=utf-8',
				'x-content-type-options': 'nosniff'
			}
		});
	} catch (err) {
		if (err.status === 400) error(400, 'Not a container name');
		if (err.status === 404) error(404, 'No such container');
		console.error(`logs for ${params.name}:`, err);
		error(502, 'Could not reach Docker.');
	}
}
