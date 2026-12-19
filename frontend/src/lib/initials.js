export function initialsOf(user) {
	return (user?.name || user?.email || '?')
		.split(/[\s@.]+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => w[0].toUpperCase())
		.join('');
}
