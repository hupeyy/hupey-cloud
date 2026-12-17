// `app` is the folder under apps/ that runs the feature; Docker status is looked up by it.
export const features = [
	{
		id: 'recipes',
		label: 'Recipes',
		app: 'mealie',
		appName: 'Mealie',
		appUrl: 'https://recipes.hupey.cloud',
		line: 'Import recipes and plan the week.',
		description: 'The family cookbook. Import from any recipe site, then plan the week in Mealie.'
	},
	{
		id: 'gym',
		label: 'Gym',
		app: 'opengym',
		appName: 'openGym',
		appUrl: 'https://gym.hupey.cloud',
		line: 'Log workouts and see the week.',
		description: 'Log workouts and track the week in openGym.'
	},
	{
		id: 'minecraft',
		label: 'Minecraft',
		app: 'minecraft',
		appName: 'Minecraft server',
		appUrl: null,
		address: 'hupey.cloud:25565',
		line: 'Server address and who is online.',
		description: 'The family Minecraft server. Copy the address into the game to join.'
	},
	{
		id: 'terraria',
		label: 'Terraria',
		app: 'terraria',
		appName: 'Terraria server',
		appUrl: null,
		address: 'hupey.cloud:7777',
		line: 'Server address and world.',
		description: 'The Terraria server. Copy the address into the game to join.'
	}
];

export const findFeature = (id) => features.find((f) => f.id === id);
