import SESSION_QUIET_LIMIT_MS from "@/util/sessionQuietLimit/index.js";
import type { Presence } from "@/service/session/records/shared/presenceRecord/index.js";
import type { HoldLine, ObserverEvent, StatusLine } from "@/service/session/records/shared/schema/index.js";
import type { SessionLiveness } from "@/service/session/records/types/index.js";

const MINUTE_MS = 60 * 1000;

/**
 * The one liveness rule (brief commitments 23, 25 as revised), pure. The
 * session's state is its newest status line, by `seq`: a `closed` line ends it
 * (`ended`, with that line's `how` as `closedHow`); anything else, including no
 * status line at all, a presence in state `ended` and an old ended mark, leaves
 * it open, reading the presence's `working` or `waiting` state, else `working`.
 * `heldBy` is the holders of the newest hold line by `seq` when that line is
 * `halted` and the session is not ended, else null. `transcriptClosed` is passed
 * through as evidence only and never changes `state`. Nothing ends a session by
 * itself: quiet time only sets `maybeStuck`, once `now` is more than
 * `SESSION_QUIET_LIMIT_MS` past the newest of the presence time, the
 * transcript's last write and the newest event time. No pid, no heartbeat.
 */
export default function judgeLiveness({
	events,
	presence,
	transcriptActivityAt,
	transcriptClosed,
	now,
}: {
	events: ObserverEvent[];
	presence: Presence | null;
	transcriptActivityAt: string | null;
	transcriptClosed: boolean;
	now: number;
}): SessionLiveness {
	// 1. The newest of the three activity sources, kept as the ISO string it came as.
	const stamps = [presence?.at, transcriptActivityAt, ...events.map((event) => event.ts)]
		.filter((stamp): stamp is string => typeof stamp === "string")
		.map((stamp) => ({ stamp, time: Date.parse(stamp) }))
		.filter(({ time }) => Number.isFinite(time));
	const newest = stamps.reduce<{ stamp: string; time: number } | null>(
		(latest, candidate) => (latest === null || candidate.time > latest.time ? candidate : latest),
		null,
	);
	const lastActivityAt = newest?.stamp ?? null;
	const quietMs = newest === null ? 0 : Math.max(0, now - newest.time);
	const quietMinutes = Math.floor(quietMs / MINUTE_MS);

	// 2. The state is the newest status line: a closed one ends the session.
	const status = findNewest<StatusLine>(events, (event): event is StatusLine => isStatusKind(event.kind));
	if (status?.kind === "closed") {
		return {
			state: "ended",
			lastActivityAt,
			quietMinutes,
			maybeStuck: false,
			closedHow: status.how,
			heldBy: null,
			transcriptClosed,
		};
	}

	// 3. Open: the newest hold line holds the session only while it is a halt.
	const hold = findNewest<HoldLine>(events, (event): event is HoldLine => isHoldKind(event.kind));

	return {
		state: presence?.state === "waiting" ? "waiting" : "working",
		lastActivityAt,
		quietMinutes,
		maybeStuck: newest !== null && quietMs > SESSION_QUIET_LIMIT_MS,
		heldBy: hold?.kind === "halted" ? hold.holders : null,
		transcriptClosed,
	};
}

/** The event matching `test` with the greatest `seq`; the later one in the array wins a tie. */
function findNewest<T extends ObserverEvent>(events: ObserverEvent[], test: (event: ObserverEvent) => event is T): T | null {
	let newest: T | null = null;
	for (const event of events) {
		if (!test(event)) continue;
		if (newest === null || event.seq >= newest.seq) newest = event;
	}
	return newest;
}

/** True for the three kinds that make up a log's status. */
function isStatusKind(kind: ObserverEvent["kind"]): boolean {
	return kind === "started" || kind === "closed" || kind === "reopened";
}

/** True for the two kinds that make up a log's hold. */
function isHoldKind(kind: ObserverEvent["kind"]): boolean {
	return kind === "halted" || kind === "halt_cleared";
}
