import { redirect } from '@sveltejs/kit';
import { ROLE_COOKIE } from '$lib/demo/role.js';
import { requireDemo } from '$lib/server/demo.js';

export async function POST(event) {
	await requireDemo(event);
	const form = await event.request.formData();
	const role = form.get('role') === 'admin' ? 'admin' : 'user';
	event.cookies.set(ROLE_COOKIE, role, { path: '/demo', httpOnly: true, sameSite: 'lax' });
	const back = String(form.get('back') ?? '');
	redirect(303, /^\/demo(\/[\w/-]*)?$/.test(back) ? back : '/demo');
}
