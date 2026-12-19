import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCaption, restoreLineBreaks } from '../../src/lib/recipe-caption.js';

const NOODLES = `Crispy chili garlic noodles 🌶️
Serves 2

Ingredients
- 200 g wheat noodles
- 4 cloves garlic, minced
- 2 tbsp chili crisp
- 1 tbsp soy sauce
- 1 tsp black vinegar
- 2 spring onions

Steps
1. Boil the noodles, then drain.
2. Fry garlic in oil until golden.
3. Toss everything together and serve.

#noodles #quickdinner`;

test('parseCaption reads the design sample: name, 6 ingredients, 3 steps, no hashtags', () => {
	const recipe = parseCaption(NOODLES);
	assert.equal(recipe.name, 'Crispy chili garlic noodles');
	assert.equal(recipe.description, 'Serves 2');
	assert.deepEqual(
		recipe.ingredients.map((i) => i.note),
		[
			'200 g wheat noodles',
			'4 cloves garlic, minced',
			'2 tbsp chili crisp',
			'1 tbsp soy sauce',
			'1 tsp black vinegar',
			'2 spring onions'
		]
	);
	assert.deepEqual(
		recipe.steps.map((s) => s.text),
		[
			'Boil the noodles, then drain.',
			'Fry garlic in oil until golden.',
			'Toss everything together and serve.'
		]
	);
	assert.ok(!JSON.stringify(recipe).includes('#'));
});

test('parseCaption gives an empty recipe for blank text', () => {
	for (const text of ['', '   ', '\n\n']) {
		assert.deepEqual(parseCaption(text), {
			name: '',
			description: '',
			ingredients: [],
			steps: [],
			notes: []
		});
	}
});

test('parseCaption keeps "For the ..." sections as ingredient titles', () => {
	const recipe = parseCaption('Toast\nFor the topping: 1 tbsp butter\n- 1 pinch salt');
	assert.deepEqual(recipe.ingredients, [
		{ title: 'Topping', note: '1 tbsp butter' },
		{ title: '', note: '1 pinch salt' }
	]);
});

test('restoreLineBreaks leaves a caption that already has line breaks as it is', () => {
	assert.equal(restoreLineBreaks(NOODLES), NOODLES.replace(/\n#noodles #quickdinner$/, '').trim());
});
