/**
 * Reads the parent pid out of the text of a `/proc/<pid>/stat` file: the second
 * field after the `)` that closes the command name (the name may itself hold
 * spaces and parentheses, so the last `)` is the one). Null when the text has no
 * such field.
 */
export default function parseStat({ stat }: { stat: string }): number | null {
	const close = stat.lastIndexOf(")");
	if (close === -1) return null;
	const fields = stat.slice(close + 1).trim().split(/\s+/);
	if (!/^\d+$/.test(fields[1] ?? "")) return null;
	return Number(fields[1]);
}
