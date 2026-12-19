import { env } from '$env/dynamic/private';
import { mealieLink, mealieUrl, shoppingItems, weekMeals } from '$lib/server/mealie.js';
import { minecraftStatus } from '$lib/server/minecraft.js';
import { onlineLine } from '$lib/pages/mc-status.js';

const settle = async (work, failText) => {
	try {
		return { rows: await work() };
	} catch (err) {
		console.error(failText, err);
		return { error: failText };
	}
};

const joinTool = (feature, how) => ({
	title: 'Join the server',
	text: how,
	kind: 'copy',
	value: feature.address
});

const importTool = (link) => {
	if (link.state === 'linked') {
		return {
			title: 'Import a recipe',
			text: 'Paste a recipe link or caption. The steps and ingredients land in Mealie.',
			kind: 'link',
			href: '/recipes/import',
			action: 'Open the importer'
		};
	}
	if (link.state === 'unlinked') {
		return {
			title: 'Import a recipe',
			text: 'Locked until you sign in to Mealie once with your hupey.cloud login.',
			kind: 'link',
			locked: true,
			href: mealieUrl(),
			action: 'Sign in to Mealie'
		};
	}
	return {
		title: 'Import a recipe',
		text: 'Locked for now: we could not check your Mealie account. Try again in a moment.',
		kind: 'note',
		locked: true
	};
};

const mealieAccountTool = (link) => ({
	title: 'Your Mealie account',
	text: 'The Mealie user your recipes are saved under.',
	kind: 'list',
	empty: 'Not linked yet. Sign in to Mealie once to link it.',
	...(link.state === 'linked'
		? {
				rows: [
					['Name', link.user.name],
					['Email', link.user.email]
				]
			}
		: link.state === 'unlinked'
			? { rows: [] }
			: { error: 'Could not reach Mealie.' })
});

const builders = {
	async recipes(feature, viewer) {
		const [meals, shopping, link] = await Promise.all([
			settle(weekMeals, 'Could not reach Mealie.'),
			settle(shoppingItems, 'Could not reach Mealie.'),
			mealieLink(viewer.email)
		]);
		return [
			importTool(link),
			mealieAccountTool(link),
			{
				title: 'This week',
				text: 'Meals on the plan.',
				kind: 'list',
				empty: 'Nothing planned yet.',
				...meals
			},
			{
				title: 'Shopping list',
				text: 'Items still to buy.',
				kind: 'list',
				empty: 'The list is empty.',
				...shopping
			}
		];
	},

	async gym() {
		return [];
	},

	async minecraft(feature) {
		const status = await settle(minecraftStatus, 'Could not reach the Minecraft server.');
		const online = status.rows;
		return [
			joinTool(feature, 'Add this address in Multiplayer.'),
			{
				title: 'Online now',
				text: online ? onlineLine(online) : 'Players on the server.',
				kind: 'list',
				empty: 'Nobody is online.',
				error: status.error,
				rows: online?.names.map((name) => [name, '']) ?? []
			}
		];
	},

	async terraria(feature) {
		const world = env.TERRARIA_WORLD;
		return [
			joinTool(feature, 'Add this address in Multiplayer, Join via IP.'),
			{
				title: 'World',
				text: 'The current world.',
				kind: 'list',
				empty: 'World name not set.',
				rows: world ? [['Name', world]] : []
			}
		];
	}
};

export const toolsFor = (feature, viewer) => builders[feature.id](feature, viewer);
