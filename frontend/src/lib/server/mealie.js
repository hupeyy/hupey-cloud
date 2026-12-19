import { env } from '$env/dynamic/private';
import { mealRows, shoppingRows, weekRange } from '$lib/pages/mealie-week.js';
import { mealieUserByEmail } from '$lib/mealie-owner.js';

// Mealie's API, reached over the Docker network. The token belongs to a Mealie admin, so a new
// recipe starts out owned by that admin until createRecipe hands it to ownerId.
const base = () => (env.MEALIE_API ?? 'http://mealie:9000').replace(/\/$/, '');
export const mealieUrl = () => (env.MEALIE_URL ?? 'https://recipes.hupey.cloud').replace(/\/$/, '');

async function call(method, path, body, timeoutMs = 20_000) {
	if (!env.MEALIE_API_TOKEN) throw new Error('MEALIE_API_TOKEN is not set.');
	const res = await fetch(`${base()}/api${path}`, {
		method,
		headers: {
			Authorization: `Bearer ${env.MEALIE_API_TOKEN}`,
			'Content-Type': 'application/json'
		},
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: AbortSignal.timeout(timeoutMs)
	});
	if (!res.ok) {
		const detail = (await res.text()).slice(0, 300);
		throw new Error(`Mealie ${method} ${path} returned ${res.status}: ${detail}`);
	}
	const text = await res.text();
	return text ? JSON.parse(text) : null;
}

/**
 * Create a recipe from parsed caption data and return its URL in Mealie.
 * recipe: { name, description, ingredients: [{ title, note }], steps: [{ title, text }], notes: [{ title, text }] }
 */
export async function createRecipe(recipe, { sourceUrl, imageUrl, ownerId }) {
	const slug = await call('POST', '/recipes', { name: recipe.name });
	const current = await call('GET', `/recipes/${slug}`);

	const saved = await call('PUT', `/recipes/${slug}`, {
		...current,
		...(ownerId && { userId: ownerId }),
		description: recipe.description,
		orgURL: sourceUrl,
		recipeIngredient: recipe.ingredients.map((i) => ({
			title: i.title,
			note: i.note,
			display: i.note,
			quantity: 0,
			unit: null,
			food: null,
			referenceId: crypto.randomUUID()
		})),
		recipeInstructions: recipe.steps.map((s) => ({
			id: crypto.randomUUID(),
			title: s.title,
			summary: '',
			text: s.text,
			ingredientReferences: []
		})),
		notes: recipe.notes
	});

	// The thumbnail is a nice-to-have; a failure here should not lose the recipe
	if (imageUrl) {
		await call('POST', `/recipes/${saved.slug}/image`, { url: imageUrl }).catch((err) =>
			console.error('mealie image:', err.message)
		);
	}

	const { groupSlug } = await call('GET', '/users/self');
	return `${mealieUrl()}/g/${groupSlug}/r/${saved.slug}`;
}

/**
 * Whether this hupey.cloud login has a Mealie user yet. Mealie makes one on the first sign-in.
 * @returns {Promise<{ state: 'linked', user: { id: string, name: string, email: string } }
 *   | { state: 'unlinked' } | { state: 'unknown' }>}
 */
export async function mealieLink(email) {
	try {
		const { items } = await call('GET', '/admin/users?perPage=-1');
		const user = mealieUserByEmail(items, email);
		if (!user) return { state: 'unlinked' };
		return {
			state: 'linked',
			user: { id: user.id, name: user.fullName || user.username, email: user.email }
		};
	} catch (err) {
		console.error('mealie user lookup:', err.message);
		return { state: 'unknown' };
	}
}

// The feature page waits for these reads, so they give up sooner than the importer.
const pageRead = (path) => call('GET', path, undefined, 4_000);

// Mealie runs on this zone (apps/mealie/compose.yml); the website container runs on UTC.
const MEALIE_TIME_ZONE = 'America/New_York';

export async function weekMeals(now = new Date()) {
	const { start, end } = weekRange(now, MEALIE_TIME_ZONE);
	const page = await pageRead(
		`/households/mealplans?start_date=${start}&end_date=${end}&perPage=50`
	);
	return mealRows(page?.items);
}

export async function shoppingItems() {
	const lists = await pageRead(
		'/households/shopping/lists?perPage=1&orderBy=updatedAt&orderDirection=desc'
	);
	const first = lists?.items?.[0];
	if (!first) return [];
	return shoppingRows(await pageRead(`/households/shopping/lists/${encodeURIComponent(first.id)}`));
}
