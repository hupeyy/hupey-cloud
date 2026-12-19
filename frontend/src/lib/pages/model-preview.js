// Settings for the model preview tool, kept in the URL so a link reproduces a render.

export const KNOWN_MODELS = [
	'/models/hupey-cloud.gltf',
	'/models/hupey-avatar.gltf',
	'/models/colorstack.gltf',
	'/models/computer/scene.gltf',
	'/models/connect_4/scene.gltf',
	'/models/crypto/scene.gltf',
	'/models/robot/scene.gltf'
];

export const LIMITS = {
	rot: { min: 0, max: 360, step: 1 },
	y: { min: -5, max: 3, step: 0.1 },
	scale: { min: 0.1, max: 20, step: 0.1 }
};

export const DEFAULTS = { model: KNOWN_MODELS[0], rot: 180, y: -2, scale: 2 };

const MODEL_PATH = /^\/models\/(?:[\w-]+\/)*[\w.-]+\.(?:gltf|glb)$/;

/** Only model files this site serves: a URL from elsewhere could be fetched with the admin's cookies. */
export const isModelPath = (path) => MODEL_PATH.test(path);

const DECIMAL = /^-?\d*\.?\d+$/;

function readNumber(params, key) {
	const raw = params.get(key)?.trim() ?? '';
	if (!DECIMAL.test(raw)) return DEFAULTS[key];
	const { min, max, step } = LIMITS[key];
	const value = Number((Math.round(Number(raw) / step) * step).toFixed(step < 1 ? 1 : 0));
	return value >= min && value <= max ? value : DEFAULTS[key];
}

export function readSettings(params) {
	const model = params.get('model');
	return {
		model: model && isModelPath(model) ? model : DEFAULTS.model,
		rot: readNumber(params, 'rot'),
		y: readNumber(params, 'y'),
		scale: readNumber(params, 'scale')
	};
}

export const settingsQuery = ({ model, rot, y, scale }) =>
	new URLSearchParams({ model, rot: String(rot), y: String(y), scale: String(scale) }).toString();

/** The name the site looks for in /images/previews: scene.gltf models go by their folder. */
export function previewFileName(model) {
	const parts = model.split('/');
	const file = parts.at(-1).replace(/\.(gltf|glb)$/, '');
	return `${file === 'scene' ? parts.at(-2) : file}.png`;
}
