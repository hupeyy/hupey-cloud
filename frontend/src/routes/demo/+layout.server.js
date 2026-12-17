import { ROLE_COOKIE } from '$lib/demo/role.js';
import { requireDemo } from '$lib/server/demo.js';

export async function load(event) {
	await requireDemo(event);
	const role = event.cookies.get(ROLE_COOKIE) === 'admin' ? 'admin' : 'user';
	return { role, isAdmin: role === 'admin' };
}
