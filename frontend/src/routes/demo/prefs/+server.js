import { error, redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { ROLE_COOKIE, THEME_COOKIE, THEMES } from '$lib/demo/role.js';

const cookie = { path: '/demo', httpOnly: true, sameSite: 'lax' };

// Stores the demo's role or theme choice. Theme "auto" clears the cookie so the OS setting applies.
export async function POST({ request, cookies }) {
	if (!dev) error(404, 'Not found');
	const form = await request.formData();
	const role = form.get('role');
	const theme = form.get('theme');
	if (role !== null) cookies.set(ROLE_COOKIE, role === 'admin' ? 'admin' : 'user', cookie);
	if (THEMES.includes(theme)) cookies.set(THEME_COOKIE, theme, cookie);
	else if (theme !== null) cookies.delete(THEME_COOKIE, { path: '/demo' });
	const back = String(form.get('back') ?? '');
	redirect(303, /^\/demo(\/[\w/-]*)?$/.test(back) ? back : '/demo');
}
