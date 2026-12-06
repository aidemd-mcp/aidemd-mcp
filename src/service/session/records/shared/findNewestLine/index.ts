import { open } from "node:fs/promises";

const CHUNK_BYTES = 64 * 1024;
const NEWLINE = 0x0a;

type FileHandle = Awaited<ReturnType<typeof open>>;

/**
 * Reads one log backwards in 64 KiB chunks and answers with the newest line `pick` accepts: each
 * complete line is parsed as JSON (a blank, malformed or cut-off line is skipped alone) and handed
 * to `pick`, which returns the wanted value or null to keep looking. The newest is the last in file
 * order (brief commitment 22). `found` is null when no line is accepted or the file cannot be read;
 * `size` is the file size when it was opened (0 when it could not be), the stamp a caller stores.
 * `mayMatch`, when given, is a cheap test on a line's raw bytes: a line it refuses is skipped without
 * being decoded or parsed, so it must refuse only lines `pick` would refuse too. Never throws.
 * Zod-free, because the hook calls it through `scanNewestStatus`.
 */
export default async function findNewestLine<T>({
	path,
	pick,
	mayMatch,
}: {
	path: string;
	pick: (json: unknown) => T | null;
	mayMatch?: (bytes: Buffer) => boolean;
}): Promise<{ found: T | null; size: number }> {
	let size = 0;
	try {
		const handle = await open(path, "r");
		try {
			size = (await handle.stat()).size;
			return { found: await scan({ handle, size, pick, mayMatch }), size };
		} finally {
			await handle.close();
		}
	} catch {
		return { found: null, size };
	}
}

/** Walks the first `size` bytes of the file backwards, newest line first, to the first line `pick` accepts. */
async function scan<T>({
	handle,
	size,
	pick,
	mayMatch,
}: {
	handle: FileHandle;
	size: number;
	pick: (json: unknown) => T | null;
	mayMatch?: (bytes: Buffer) => boolean;
}): Promise<T | null> {
	let position = size;
	let carry: Buffer = Buffer.alloc(0);
	while (position > 0) {
		const length = Math.min(CHUNK_BYTES, position);
		position -= length;
		const chunk = Buffer.alloc(length);
		await handle.read(chunk, 0, length, position);
		const data = Buffer.concat([chunk, carry]);
		// The bytes before the first newline may be the tail of a line that began in the previous chunk.
		let end = data.length;
		let newline = data.lastIndexOf(NEWLINE, end - 1);
		while (newline !== -1) {
			const found = readLine({ bytes: data.subarray(newline + 1, end), pick, mayMatch });
			if (found !== null) return found;
			end = newline;
			newline = end > 0 ? data.lastIndexOf(NEWLINE, end - 1) : -1;
		}
		carry = data.subarray(0, end);
	}
	return readLine({ bytes: carry, pick, mayMatch });
}

/** What `pick` makes of one line, or null when `mayMatch` refuses it, the line is blank, is not JSON or `pick` refuses it. */
function readLine<T>({
	bytes,
	pick,
	mayMatch,
}: {
	bytes: Buffer;
	pick: (json: unknown) => T | null;
	mayMatch?: (bytes: Buffer) => boolean;
}): T | null {
	if (mayMatch !== undefined && !mayMatch(bytes)) return null;
	const text = bytes.toString("utf-8").trim();
	if (text === "") return null;
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return null;
	}
	return pick(json);
}
