import { error, redirect } from '@sveltejs/kit';

export async function load({ parent, url }) {
	const { session } = await parent();
	if (!session?.user)
		redirect(303, `/login?redirectTo=${encodeURIComponent(url.pathname + url.search)}`);
	if (!session.user.isAdmin) error(403, 'Admins only');
}
