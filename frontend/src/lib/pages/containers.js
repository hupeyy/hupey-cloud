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

export const LOG_LINES = 100;
export const MEMORY_SCALE = 2 * 1024 ** 3;

export const bytes = (n) =>
	n == null
		? '–'
		: n >= 1024 ** 3
			? `${(n / 1024 ** 3).toFixed(1)} GB`
			: `${Math.round(n / 1024 ** 2)} MB`;

// tone null means fine; 'bad' and 'wait' both need a look.
export function rowStatus(c) {
	if (c.state === 'exited' || c.state === 'dead') {
		return { text: c.exitCode != null ? `${c.state} (${c.exitCode})` : c.state, tone: 'bad' };
	}
	if (c.state !== 'running') return { text: c.state, tone: 'wait' };
	if (c.health === 'unhealthy') return { text: 'unhealthy', tone: 'bad' };
	if (c.health === 'starting') return { text: 'starting', tone: 'wait' };
	return { text: 'running', tone: null };
}

export function byApp(a, b) {
	if ((a.app == null) !== (b.app == null)) return a.app == null ? 1 : -1;
	return (a.app ?? '').localeCompare(b.app ?? '') || a.container.localeCompare(b.container);
}

export function logsError(status) {
	if (status === 401) return 'Your session ended. Sign in again.';
	if (status === 403) return 'Logs are for admins only.';
	if (status === 404) return 'That container is gone.';
	return 'Could not reach Docker.';
}

export function containerSummary(rows) {
	const known = rows.filter((c) => c.memory != null);
	return {
		running: rows.filter((c) => c.state === 'running').length,
		total: rows.length,
		apps: new Set(rows.map((c) => c.app).filter(Boolean)).size,
		memory: known.length ? known.reduce((sum, c) => sum + c.memory, 0) : null,
		memoryMissing: rows.filter((c) => c.state === 'running' && c.memory == null).length,
		toCheck: rows
			.map((c) => ({ c, status: rowStatus(c) }))
			.filter(({ status }) => status.tone)
			.map(({ c, status }) => `${c.container} ${status.text}`)
	};
}

// A container without a TTY sends its logs in frames: [stream, 0, 0, 0, length (4 bytes BE)].
// With a TTY the bytes are plain text.
function isFramed(bytes) {
	return bytes.length >= 8 && bytes[0] <= 2 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0;
}

export function demuxDockerLogs(bytes) {
	const buf = Buffer.from(bytes);
	if (!isFramed(buf)) return buf.toString('utf8');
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
