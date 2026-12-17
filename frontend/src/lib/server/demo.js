import { error, redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

// The demo fakes the role over sample data. It runs under `vite dev`, or on a server started with
// DEMO_ENABLED=true (dev.hupey.cloud only), and only for a signed-in user. Elsewhere it is a 404.
export async function requireDemo(event) {
	if (!dev && env.DEMO_ENABLED !== 'true') error(404, 'Not found');
	const session = await event.locals.auth();
	if (!session?.user) {
		redirect(303, `/login?redirectTo=${encodeURIComponent(event.url.pathname)}`);
	}
}
