// Mealie creates one user per hupey.cloud login (OIDC), with that login's email.
export function ownerIdFor(users, email) {
	const wanted = email?.trim().toLowerCase();
	if (!wanted) return null;
	return users?.find((u) => u.email?.trim().toLowerCase() === wanted)?.id ?? null;
}
