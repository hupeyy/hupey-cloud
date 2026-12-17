// Minecraft "server list ping": the status a game client sees before it joins.
const PROTOCOL_ANY = -1;
const NEXT_STATE_STATUS = 1;
const MAX_NAMES = 12;

export function varint(value) {
	const bytes = [];
	let v = value >>> 0;
	do {
		let b = v & 0x7f;
		v >>>= 7;
		if (v) b |= 0x80;
		bytes.push(b);
	} while (v);
	return Buffer.from(bytes);
}

function readVarint(buf, at) {
	let value = 0;
	for (let i = 0; i < 5; i++) {
		if (at + i >= buf.length) return null;
		const b = buf[at + i];
		value |= (b & 0x7f) << (7 * i);
		if (!(b & 0x80)) return { value, next: at + i + 1 };
	}
	throw new Error('Minecraft status: varint too long');
}

const packet = (...parts) => {
	const body = Buffer.concat(parts);
	return Buffer.concat([varint(body.length), body]);
};

export function handshake(host, port) {
	const name = Buffer.from(host, 'utf8');
	const portBytes = Buffer.alloc(2);
	portBytes.writeUInt16BE(port);
	return Buffer.concat([
		packet(
			varint(0),
			varint(PROTOCOL_ANY),
			varint(name.length),
			name,
			portBytes,
			varint(NEXT_STATE_STATUS)
		),
		packet(varint(0))
	]);
}

// null: wait for more bytes. Throws when the reply is not a status response.
export function readStatus(buf) {
	const length = readVarint(buf, 0);
	if (!length) return null;
	if (buf.length < length.next + length.value) return null;
	const id = readVarint(buf, length.next);
	if (id?.value !== 0) throw new Error('Minecraft status: unexpected packet');
	const size = readVarint(buf, id.next);
	const json = JSON.parse(buf.subarray(size.next, size.next + size.value).toString('utf8'));
	const players = json.players;
	if (!players || typeof players.online !== 'number')
		throw new Error('Minecraft status: no players');
	return {
		online: players.online,
		max: typeof players.max === 'number' ? players.max : null,
		names: (players.sample ?? []).slice(0, MAX_NAMES).map((p) => String(p.name))
	};
}

export function onlineLine({ online, max }) {
	if (max !== null) return `${online} of ${max} players.`;
	return `${online} ${online === 1 ? 'player' : 'players'} online.`;
}
