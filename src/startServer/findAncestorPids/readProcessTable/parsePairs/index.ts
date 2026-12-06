/**
 * Parses text lines of two non-negative integers, `<pid> <parent pid>`, into a
 * pid -> parent pid map. Lines that are not such a pair are skipped. Returns
 * null when no line parsed, so unreadable output reads as no table at all.
 */
export default function parsePairs({ text }: { text: string }): Map<number, number> | null {
	const parents = new Map<number, number>();
	for (const line of text.split(/\r?\n/)) {
		const match = /^\s*(\d+)\s+(\d+)\s*$/.exec(line);
		if (match === null) continue;
		const pid = Number(match[1]);
		const parent = Number(match[2]);
		if (Number.isSafeInteger(pid) && Number.isSafeInteger(parent)) parents.set(pid, parent);
	}
	return parents.size > 0 ? parents : null;
}
