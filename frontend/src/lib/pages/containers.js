// Stopping one of these from a web page would cut off sign-in or the page itself.
const LOCKED_SERVICES = new Set([
	'authentik-db',
	'authentik-server',
	'authentik-worker',
	'nginx',
	'frontend',
	'docker-proxy'
]);

export function isLocked(service) {
	return LOCKED_SERVICES.has(service);
}

// Docker's own name rule; the name goes into the Docker API path.
const CONTAINER_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;

export function isContainerName(name) {
	return typeof name === 'string' && CONTAINER_NAME.test(name);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function uptime(startedAt, now = Date.now()) {
	const started = Date.parse(startedAt ?? '');
	if (!Number.isFinite(started) || started <= 0) return null;
	const ms = Math.max(0, now - started);
	const days = Math.floor(ms / DAY);
	const hours = Math.floor((ms % DAY) / HOUR);
	const minutes = Math.floor((ms % HOUR) / MINUTE);
	if (days) return `${days}d ${hours}h`;
	if (hours) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
}

export function containerSummary(rows) {
	return {
		running: rows.filter((c) => c.state === 'running').length,
		total: rows.length,
		apps: new Set(rows.map((c) => c.app).filter(Boolean)).size,
		memory: rows.reduce((sum, c) => sum + (c.memory ?? 0), 0),
		toCheck: rows.filter((c) => c.state !== 'running').map((c) => `${c.name} ${c.state}`)
	};
}

// A container without a TTY sends its logs in frames: [stream, 0, 0, 0, length (4 bytes BE)].
// With a TTY the bytes are plain text.
function isFramed(bytes) {
	return bytes.length >= 8 && bytes[0] <= 2 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0;
}

export function demuxDockerLogs(bytes) {
	const buf = Buffer.from(bytes);
	if (!isFramed(buf)) return buf.length < 8 && buf[0] <= 2 ? '' : buf.toString('utf8');
	const parts = [];
	let at = 0;
	while (at + 8 <= buf.length) {
		const end = at + 8 + buf.readUInt32BE(at + 4);
		if (end > buf.length) break;
		parts.push(buf.subarray(at + 8, end));
		at = end;
	}
	return Buffer.concat(parts).toString('utf8');
}

const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;

export function lastLines(text, n) {
	const lines = text.replace(ANSI, '').replace(/\r/g, '').replace(/\n$/, '').split('\n');
	return lines.slice(-n).join('\n');
}
