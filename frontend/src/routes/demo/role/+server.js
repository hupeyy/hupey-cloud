import { error, redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { ROLE_COOKIE } from '$lib/demo/role.js';

export async function POST({ request, cookies }) {
	if (!dev) error(404, 'Not found');
	const form = await request.formData();
	const role = form.get('role') === 'admin' ? 'admin' : 'user';
	const back = String(form.get('back') ?? '');
	cookies.set(ROLE_COOKIE, role, { path: '/demo', httpOnly: true, sameSite: 'lax' });
	redirect(303, /^\/demo(\/[\w/-]*)?$/.test(back) ? back : '/demo');
}
