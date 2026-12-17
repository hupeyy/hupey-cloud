export function frame(stream, text) {
	const body = Buffer.from(text, 'utf8');
	const head = Buffer.alloc(8);
	head[0] = stream;
	head.writeUInt32BE(body.length, 4);
	return Buffer.concat([head, body]);
}
