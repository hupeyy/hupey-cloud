import { error } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { ROLE_COOKIE, THEME_COOKIE, THEMES } from '$lib/demo/role.js';

// The demo fakes the signed-in role, so it exists only under `vite dev`; built servers return 404.
export function load({ cookies }) {
	if (!dev) error(404, 'Not found');
	const role = cookies.get(ROLE_COOKIE) === 'admin' ? 'admin' : 'user';
	const saved = cookies.get(THEME_COOKIE);
	return { role, isAdmin: role === 'admin', theme: THEMES.includes(saved) ? saved : null };
}
