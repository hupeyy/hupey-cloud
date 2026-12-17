// Sample data for the /demo prototype. Made up: no real hosts, people or secrets.

export const features = [
	{
		id: 'recipes',
		label: 'Recipes',
		app: 'Mealie',
		appUrl: 'https://recipes.hupey.cloud',
		line: 'Import recipes and plan the week.',
		description: 'The family cookbook. Import from any recipe site, then plan the week in Mealie.',
		status: 'Running',
		tools: [
			{
				title: 'Import a recipe',
				text: 'Paste a recipe link. The steps, photo and ingredients land in Mealie.',
				kind: 'form',
				field: {
					label: 'Recipe link',
					type: 'url',
					placeholder: 'https://recipes.example.com/soup'
				},
				action: 'Import',
				done: 'Sample only: the recipe would be imported into Mealie.',
				admin: true
			},
			{
				title: 'This week',
				text: 'Dinners on the meal plan.',
				kind: 'list',
				rows: [
					['Mon', 'Lemon orzo soup'],
					['Tue', 'Tacos'],
					['Wed', 'Sheet-pan gnocchi'],
					['Thu', 'Leftovers']
				]
			},
			{
				title: 'Shopping list',
				text: 'Items for the week, from the meal plan.',
				kind: 'list',
				rows: [
					['2', 'Lemons'],
					['1 bag', 'Orzo'],
					['8', 'Tortillas']
				]
			}
		]
	},
	{
		id: 'gym',
		label: 'Gym',
		app: 'openGym',
		appUrl: 'https://gym.hupey.cloud',
		line: 'Log sets and see the week.',
		description: 'Log workouts and track the week in openGym.',
		status: 'Running',
		tools: [
			{
				title: 'Log a set',
				text: 'Record a set without opening the full app.',
				kind: 'form',
				field: { label: 'Exercise and weight', type: 'text', placeholder: 'Squat 60 kg x 5' },
				action: 'Log set',
				done: 'Sample only: the set would be saved to openGym.'
			},
			{
				title: 'This week',
				text: 'Sessions per day.',
				kind: 'bars',
				bars: [
					['Mon', 60],
					['Tue', 0],
					['Wed', 45],
					['Thu', 75],
					['Fri', 30]
				]
			}
		]
	},
	{
		id: 'minecraft',
		label: 'Minecraft',
		app: 'Minecraft server',
		appUrl: null,
		line: 'Server address and who is online.',
		description: 'The family Minecraft server. Copy the address into the game to join.',
		status: 'Running',
		tools: [
			{
				title: 'Join the server',
				text: 'Add this address in Multiplayer.',
				kind: 'copy',
				value: 'play.example.net:25565'
			},
			{
				title: 'Online now',
				text: '2 of 10 players.',
				kind: 'list',
				rows: [
					['steve_sample', '42 min'],
					['alex_sample', '9 min']
				]
			},
			{
				title: 'Back up the world',
				text: 'Saves a copy of the world now.',
				kind: 'button',
				action: 'Back up now',
				done: 'Sample only: a backup would start.',
				admin: true
			}
		]
	},
	{
		id: 'terraria',
		label: 'Terraria',
		app: 'Terraria server',
		appUrl: null,
		line: 'Server address and world.',
		description: 'The Terraria server. Copy the address into the game to join.',
		status: 'Starting',
		tools: [
			{
				title: 'Join the server',
				text: 'Add this address in Multiplayer, Join via IP.',
				kind: 'copy',
				value: 'play.example.net:7777'
			},
			{
				title: 'World',
				text: 'The current world.',
				kind: 'list',
				rows: [
					['Name', 'Sample Isle'],
					['Size', 'Medium'],
					['Mode', 'Classic']
				]
			},
			{
				title: 'Restart the world',
				text: 'Use when the server hangs.',
				kind: 'button',
				action: 'Restart',
				done: 'Sample only: the server would restart.',
				admin: true
			}
		]
	}
];

export const findFeature = (id) => features.find((f) => f.id === id);

export const toolsFor = (feature, isAdmin) => feature.tools.filter((t) => isAdmin || !t.admin);
