/** The name the site looks for in /images/previews: scene.gltf models go by their folder. */
export function previewFileName(model) {
	const parts = model.split('/');
	const file = parts.at(-1).replace(/\.(gltf|glb)$/, '');
	return `${file === 'scene' ? parts.at(-2) : file}.png`;
}
