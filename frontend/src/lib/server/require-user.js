import { redirect } from '@sveltejs/kit';

// A layout load does not guard form actions or sibling page loads: call this in each of them too.
export async function requireUser(event) {
	const session = await event.locals.auth();
	if (!session?.user) {
		const back = event.url.pathname + event.url.search;
		redirect(303, `/login?redirectTo=${encodeURIComponent(back)}`);
	}
	return session;
}
