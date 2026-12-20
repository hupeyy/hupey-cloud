export function sitePreviewImageName(model) {
	const parts = model.split('/');
	const file = parts.at(-1).replace(/\.(gltf|glb)$/, '');
	return `${file === 'scene' ? parts.at(-2) : file}.png`;
}
