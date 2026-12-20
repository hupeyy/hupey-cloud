import { env } from '$env/dynamic/private';

const DEFAULT_ISSUER = 'https://auth.hupey.cloud/';

export function load() {
	const authOrigin = new URL(env.AUTH_AUTHENTIK_ISSUER || DEFAULT_ISSUER).origin;
	return { authOrigin };
}
