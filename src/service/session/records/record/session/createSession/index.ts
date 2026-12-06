import clockSeq from "@/service/session/records/shared/statusLine/clockSeq/index.js";
import type { ProcessSession } from "@/service/session/records/types/index.js";

/**
 * Builds the process's session for one log: its id, the Claude id it was found
 * from, a clock-ordered seq counter (`max(last + 1, now_ms * 1000)`, strictly
 * increasing within the process, brief commitment 30) and an append queue that
 * survives a rejected write.
 */
export default function createSession({
	logId,
	claudeSessionId,
}: {
	logId: string;
	claudeSessionId: string | null;
}): ProcessSession {
	let last = 0;
	let tail: Promise<unknown> = Promise.resolve();

	return {
		sessionId: logId,
		claudeSessionId,
		pid: process.pid,
		beganRecorded: false,
		nextSeq: () => {
			last = clockSeq({ now: Date.now(), floor: last });
			return last;
		},
		enqueue: <T>(write: () => Promise<T>): Promise<T> => {
			// Run after the previous write settles, whether it resolved or rejected.
			const result = tail.then(write, write);
			tail = result.catch(() => undefined);
			return result;
		},
	};
}
