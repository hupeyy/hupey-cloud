import { env } from '$env/dynamic/private';
import { appOf, healthOf } from '$lib/pages/apps.js';
import { cachedFor } from '$lib/cache.js';
import { demuxDockerLogs, isContainerName, isLocked, lastLines } from '$lib/pages/containers.js';

// Lists containers through the read-only docker-socket-proxy.
// Labels used: cloud.name, cloud.url (clickable link), cloud.address (copyable host:port).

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

export const LOG_LINES = 100;

export async function containerLogs(name) {
	if (!isContainerName(name)) {
		throw Object.assign(new Error('Not a container name.'), { status: 400 });
	}
	const res = await request(`/containers/${name}/logs?stdout=1&stderr=1&tail=${LOG_LINES}`);
	return lastLines(demuxDockerLogs(await res.arrayBuffer()), LOG_LINES);
}

// Health check status, restart count and start time
async function inspect(id) {
	const j = await api(`/containers/${id}/json`);
	return {
		health: j.State.Health?.Status ?? null,
		restarts: j.RestartCount,
		startedAt: j.State.Running ? j.State.StartedAt : null,
		exitCode: j.State.Running ? null : j.State.ExitCode
	};
}

// CPU as % of the whole host; memory is null when the kernel has memory cgroups disabled
async function stats(id) {
	const s = await api(`/containers/${id}/stats?stream=false`);
	const cpuDelta = s.cpu_stats.cpu_usage.total_usage - s.precpu_stats.cpu_usage.total_usage;
	const sysDelta = s.cpu_stats.system_cpu_usage - s.precpu_stats.system_cpu_usage;
	const m = s.memory_stats;
	return {
		cpu: sysDelta > 0 ? (cpuDelta / sysDelta) * 100 : 0,
		memory: m.usage != null ? m.usage - (m.stats?.inactive_file ?? 0) : null
	};
}

export async function listContainers() {
	const raw = await api('/containers/json?all=1');

	return (
		await Promise.all(
			raw.map(async (c) => {
				const labels = c.Labels ?? {};
				const running = c.State === 'running';
				const [details, usage] = await Promise.all([
					inspect(c.Id).catch(() => ({})),
					running ? stats(c.Id).catch(() => null) : null
				]);
				const ports = [
					...new Set(
						(c.Ports ?? []).filter((p) => p.PublicPort).map((p) => `${p.PublicPort}/${p.Type}`)
					)
				];
				const service = labels['com.docker.compose.service'] ?? null;
				return {
					id: c.Id.slice(0, 12),
					app: appOf(labels),
					service,
					locked: isLocked(service),
					name: labels['cloud.name'] ?? c.Names[0].replace(/^\//, ''),
					container: c.Names[0].replace(/^\//, ''),
					image: c.Image,
					state: c.State,
					status: c.Status,
					url: labels['cloud.url'] ?? null,
					address: labels['cloud.address'] ?? null,
					listed: 'cloud.name' in labels,
					ports,
					...details,
					cpu: usage?.cpu ?? null,
					memory: usage?.memory ?? null
				};
			})
		)
	).sort((a, b) => a.name.localeCompare(b.name));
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
