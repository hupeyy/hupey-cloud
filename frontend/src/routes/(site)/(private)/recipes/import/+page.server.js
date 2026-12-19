import { fail } from '@sveltejs/kit';
import { requireUser } from '$lib/server/require-user.js';
import { fetchPost, checkUrl } from '$lib/server/social.js';
import { createRecipe, mealieLink, mealieUrl } from '$lib/server/mealie.js';
import { parseCaption, restoreLineBreaks } from '$lib/recipe-caption.js';

const LOCKED = {
	unlinked: [403, 'Import is locked until you sign in to Mealie once with your hupey.cloud login.'],
	unknown: [503, 'We could not check your Mealie account. Try again in a moment.']
};

async function linkedMealieUser(event) {
	const session = await requireUser(event);
	const link = await mealieLink(session.user.email);
	if (link.state === 'linked') return { user: link.user };
	const [status, error] = LOCKED[link.state];
	return { locked: fail(status, { error }) };
}

export async function load(event) {
	const session = await requireUser(event);
	const { state } = await mealieLink(session.user.email);
	return { mealie: { state, signInUrl: mealieUrl() } };
}

export const actions = {
	// Look up a post and return its caption, with line breaks restored, for editing
	fetch: async (event) => {
		const { locked } = await linkedMealieUser(event);
		if (locked) return locked;
		const url = String((await event.request.formData()).get('url') ?? '');
		try {
			const post = await fetchPost(url);
			return { post, text: restoreLineBreaks(post.caption) };
		} catch (err) {
			return fail(400, { url, error: err.message });
		}
	},

	// Parse the (possibly edited) caption and create the recipe in Mealie
	save: async (event) => {
		const { user, locked } = await linkedMealieUser(event);
		if (locked) return locked;
		const form = await event.request.formData();
		const text = String(form.get('text') ?? '');
		const name = String(form.get('name') ?? '').trim();
		const thumbnail = String(form.get('thumbnail') ?? '') || null;

		let sourceUrl;
		try {
			sourceUrl = checkUrl(String(form.get('url') ?? ''));
		} catch (err) {
			return fail(400, { error: err.message });
		}

		const recipe = parseCaption(text);
		if (name) recipe.name = name;
		if (!recipe.name) return fail(400, { error: 'The recipe needs a name.' });
		if (!recipe.ingredients.length && !recipe.steps.length) {
			return fail(400, { error: 'No ingredients or steps were found in the caption.' });
		}

		// Only fetch thumbnails from the platforms' own CDNs
		const imageUrl =
			thumbnail &&
			/^https:\/\/[^/]+\.(tiktokcdn(-us)?\.com|cdninstagram\.com|fbcdn\.net)\//.test(thumbnail)
				? thumbnail
				: null;

		try {
			const link = await createRecipe(recipe, { sourceUrl, imageUrl, ownerId: user.id });
			return { saved: { name: recipe.name, link } };
		} catch (err) {
			console.error('mealie import:', err);
			return fail(502, { error: 'Mealie did not accept the recipe. Try again in a moment.' });
		}
	}
};
