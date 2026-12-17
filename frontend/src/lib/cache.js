// Keeps a successful result for ttlMs and shares one call between requests that arrive together.
// A failure is not kept, so the next request tries again.
export function cachedFor(ttlMs, load, now = Date.now) {
	let pending = null;
	let loadedAt = 0;
	return () => {
		if (pending && now() - loadedAt < ttlMs) return pending;
		loadedAt = now();
		pending = load().catch((err) => {
			pending = null;
			throw err;
		});
		return pending;
	};
}
