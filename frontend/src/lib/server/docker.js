import { env } from '$env/dynamic/private';
import { appOf, healthOf } from '$lib/pages/apps.js';
import { cachedFor } from '$lib/cache.js';
import {
	LOG_LINES,
	byApp,
	demuxDockerLogs,
	isContainerName,
	isLocked,
	lastLines
} from '$lib/pages/containers.js';

// Reads containers through the read-only docker-socket-proxy.

async function request(path) {
	if (!env.DOCKER_API) throw new Error('DOCKER_API is not set.');
	const res = await fetch(`${env.DOCKER_API}${path}`, { signal: AbortSignal.timeout(5_000) });
	if (!res.ok) {
		throw Object.assign(new Error(`Docker API ${path} returned ${res.status}`), {
			status: res.status
		});
	}
	return res;
}

async function api(path) {
	return (await request(path)).json();
}

export async function containerLogs(name) {
	if (!isContainerName(name)) {
		throw Object.assign(new Error('Not a container name.'), { status: 400 });
	}
	const res = await request(`/containers/${name}/logs?stdout=1&stderr=1&tail=${LOG_LINES}`);
	return lastLines(demuxDockerLogs(await res.arrayBuffer()), LOG_LINES);
}

// Health check status and start time
async function inspect(id) {
	const j = await api(`/containers/${id}/json`);
	return {
		health: j.State.Health?.Status ?? null,
		startedAt: j.State.Running ? j.State.StartedAt : null,
		exitCode: j.State.Running ? null : j.State.ExitCode
	};
}

// null when the kernel has memory cgroups disabled
async function memoryOf(id) {
	const m = (await api(`/containers/${id}/stats?stream=false`)).memory_stats;
	return m.usage != null ? m.usage - (m.stats?.inactive_file ?? 0) : null;
}

export async function listContainers() {
	const raw = await api('/containers/json?all=1');

	return (
		await Promise.all(
			raw.map(async (c) => {
				const labels = c.Labels ?? {};
				const [details, memory] = await Promise.all([
					inspect(c.Id).catch(() => ({})),
					c.State === 'running' ? memoryOf(c.Id).catch(() => null) : null
				]);
				return {
					id: c.Id.slice(0, 12),
					app: appOf(labels),
					locked: isLocked(labels['com.docker.compose.service']),
					container: c.Names[0].replace(/^\//, ''),
					state: c.State,
					...details,
					memory
				};
			})
		)
	).sort(byApp);
}

// One call, no per-container stats: enough to show whether each app is up. The home page is
// public, so a burst of visitors shares one Docker call every 10 s.
export const listAppStates = cachedFor(10_000, async () => {
	const raw = await api('/containers/json?all=1');
	return raw.map((c) => ({ app: appOf(c.Labels), state: c.State, health: healthOf(c.Status) }));
});

// For pages that show status: Docker down gives null states and a line saying so.
export async function appStatesForPage(page) {
	try {
		return { states: await listAppStates(), statusError: null };
	} catch (err) {
		console.error(`${page} app states:`, err);
		return { states: null, statusError: 'Could not reach Docker, so status is unknown.' };
	}
}
