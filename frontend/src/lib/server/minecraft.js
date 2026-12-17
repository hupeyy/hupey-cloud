import net from 'node:net';
import { env } from '$env/dynamic/private';
import { handshake, readStatus } from '$lib/pages/mc-status.js';

const MAX_REPLY_BYTES = 64 * 1024;

export function minecraftStatus({ timeoutMs = 3_000 } = {}) {
	const host = env.MINECRAFT_HOST ?? 'mc';
	const port = Number(env.MINECRAFT_PORT ?? 25565);
	return new Promise((resolve, reject) => {
		const socket = net.connect({ host, port });
		let buf = Buffer.alloc(0);
		const fail = (err) => {
			socket.destroy();
			reject(err);
		};
		socket.setTimeout(timeoutMs, () => fail(new Error('Minecraft status: timed out')));
		socket.on('error', fail);
		socket.on('connect', () => socket.write(handshake(host, port)));
		socket.on('data', (chunk) => {
			buf = Buffer.concat([buf, chunk]);
			if (buf.length > MAX_REPLY_BYTES) return fail(new Error('Minecraft status: reply too large'));
			try {
				const status = readStatus(buf);
				if (!status) return;
				socket.destroy();
				resolve(status);
			} catch (err) {
				fail(err);
			}
		});
		socket.on('end', () => fail(new Error('Minecraft status: closed early')));
	});
}
