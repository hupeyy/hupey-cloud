// A stand-in for Mealie's API, for local runs of the importer. Keeps recipes in memory.
// Usage: node tests/mock-mealie.mjs [port]   then run the dev server with
// MEALIE_API=http://127.0.0.1:<port> MEALIE_API_TOKEN=mock-token
// Test hooks: GET /__recipes (JSON), GET /__recipes.html, POST /__reset, POST /__users-fail,
// POST /__member-unlinked (the member has never signed in to Mealie), POST /__users-slow (15 s)
import { createServer } from 'node:http';

const port = Number(process.argv[2] ?? 5199);
const SHARED = { id: 'u-shared', email: 'importer@hupey.cloud', fullName: 'Shared importer' };
const MEMBER = { id: 'u-member', email: 'dev@localhost', fullName: 'Dev user' };
let recipes = new Map();
let usersFail = false;
let memberLinked = true;
let usersSlow = false;

const send = (res, status, body, type = 'application/json') => {
	res.writeHead(status, { 'content-type': type });
	res.end(type === 'application/json' ? JSON.stringify(body) : body);
};
const readBody = async (req) => {
	let data = '';
	for await (const chunk of req) data += chunk;
	return data ? JSON.parse(data) : null;
};
const ownerName = (id) => [SHARED, MEMBER].find((u) => u.id === id)?.fullName ?? id;

createServer(async (req, res) => {
	const url = new URL(req.url, 'http://mock');
	const path = url.pathname;
	if (path === '/__recipes') return send(res, 200, [...recipes.values()]);
	if (path === '/__recipes.html') {
		const rows = [...recipes.values()]
			.map((r) => `<tr><td>${r.name}</td><td>${ownerName(r.userId)}</td></tr>`)
			.join('');
		return send(
			res,
			200,
			`<!doctype html><meta charset="utf-8"><title>Mock Mealie</title><body style="font:20px system-ui;padding:24px"><h1>Mock Mealie: recipes</h1><table border="1" cellpadding="8"><tr><th>Recipe</th><th>Owner</th></tr>${rows}</table>`,
			'text/html'
		);
	}
	if (path === '/__reset') {
		recipes = new Map();
		usersFail = false;
		memberLinked = true;
		usersSlow = false;
		return send(res, 200, {});
	}
	if (path === '/__member-unlinked') {
		memberLinked = false;
		return send(res, 200, {});
	}
	if (path === '/__users-slow') {
		usersSlow = true;
		return send(res, 200, {});
	}
	if (path === '/__users-fail') {
		usersFail = true;
		return send(res, 200, {});
	}

	if (req.headers.authorization !== 'Bearer mock-token')
		return send(res, 401, { detail: 'bad token' });
	const body = await readBody(req);

	if (path === '/api/admin/users' && req.method === 'GET') {
		if (usersFail) return send(res, 500, { detail: 'mock failure' });
		if (usersSlow) await new Promise((r) => setTimeout(r, 15_000));
		const items = memberLinked ? [SHARED, MEMBER] : [SHARED];
		return send(res, 200, { items, page: 1, total: items.length });
	}
	if (path === '/api/users/self') return send(res, 200, { ...SHARED, groupSlug: 'home' });
	if (path === '/api/recipes' && req.method === 'POST') {
		const slug = body.name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '');
		recipes.set(slug, { slug, name: body.name, userId: SHARED.id, settings: {} });
		return send(res, 201, slug);
	}
	const one = path.match(/^\/api\/recipes\/([^/]+)(\/image)?$/);
	if (one && recipes.has(one[1])) {
		if (one[2]) return send(res, 200, {});
		if (req.method === 'GET') return send(res, 200, recipes.get(one[1]));
		if (req.method === 'PUT') {
			recipes.set(one[1], { ...recipes.get(one[1]), ...body, slug: one[1] });
			return send(res, 200, recipes.get(one[1]));
		}
	}
	send(res, 404, { detail: 'not found' });
}).listen(port, '127.0.0.1', () => console.log(`mock mealie on ${port}`));
