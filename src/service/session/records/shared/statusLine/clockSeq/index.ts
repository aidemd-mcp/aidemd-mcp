import { randomInt } from "node:crypto";

/** Lowest offset, in microsecond-scale units, a hook adds to its millisecond clock. */
const HOOK_BAND_START = 500;

/** Width of the hook's random offset: 0 to 499, so a hook's seq stays in the band 500 to 999. */
const HOOK_BAND_WIDTH = 500;

/**
 * The `seq` of one stored line, ordered by the clock across every writer of a log
 * (brief commitment 30). The server passes the last seq it stamped as `floor` and
 * gets `max(floor + 1, now * 1000)`: strictly increasing within the process, and at
 * the start of its millisecond. A hook has no counter and passes no `floor`: it gets
 * `now * 1000 + 500 + random(0..499)`, in the upper half of its millisecond, so a
 * hook's line and the server's never share a seq inside one log in practice. The
 * result is always a safe integer for any current `now` (about 1.8e15 of 9e15).
 */
export default function clockSeq({ now, floor }: { now: number; floor?: number }): number {
	if (floor !== undefined) return Math.max(floor + 1, now * 1000);
	return now * 1000 + HOOK_BAND_START + randomInt(0, HOOK_BAND_WIDTH);
}
