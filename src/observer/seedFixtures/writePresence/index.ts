import touchPresence from "@/service/session/records/touchPresence/index.js";
import { MINUTE_MS } from "@/util/timeUnits/index.js";
import type { HookEventName } from "@/types/index.js";
import type { FixtureSession } from "@/observer/seedFixtures/types/index.js";

/** The hook each presence state is recorded from, as the production hooks map them. */
const HOOK_OF_STATE: Record<NonNullable<FixtureSession["presence"]>["state"], HookEventName> = {
	working: "PostToolUse",
	waiting: "Stop",
	ended: "SessionEnd",
};

/**
 * Writes the hook presence of one fixture session in the shape production writes it: through
 * `touchPresence` (a fixture Claude id, linked to the observer session, `now` minus `minutesAgo`).
 * It writes no closing: a session's end is the `closed` line `writeSessionLog` puts in its log. A
 * session with no presence writes nothing. The ping inside `touchPresence` finds no observer, because
 * the fixture observer starts after seeding, and says so in its outcome rather than throwing; a failed
 * presence write is the one failure raised here.
 */
export default async function writePresence({
	projectRoot,
	session,
	sessionId,
	now,
}: {
	projectRoot: string;
	session: FixtureSession;
	sessionId: string;
	now: number;
}): Promise<void> {
	if (session.presence === undefined) return;

	const { state, minutesAgo } = session.presence;
	const outcome = await touchPresence({
		projectRoot,
		claudeSessionId: `fixture-${sessionId}`,
		hookEvent: HOOK_OF_STATE[state],
		state,
		at: new Date(now - minutesAgo * MINUTE_MS).toISOString(),
		linkSessionId: sessionId,
	});
	if (outcome.detail !== undefined) throw new Error(`Fixture presence for ${sessionId} failed: ${outcome.detail}`);
}
