import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import createSessionId from "@/service/session/records/record/session/createSessionId/index.js";
import { SCHEMA_VERSION, schema } from "@/service/session/records/shared/schema/index.js";
import { build, type StatusFields } from "@/service/session/records/shared/statusLine/index.js";
import create from "@/util/runtimePaths/create/index.js";
import { MINUTE_MS } from "@/util/timeUnits/index.js";
import deadPid from "@/observer/seedFixtures/deadPid/index.js";
import type { FixtureSession } from "@/observer/seedFixtures/types/index.js";

/** What the project reports in its sessions' `orchestration_began`; a field left out is not reported. */
type Reported = { projectRoot?: string; kanbanTag?: string };

/**
 * Writes one fixture session as a JSONL event log in the project's runtime events folder and returns
 * the project key and the new session id. The log opens with a `started { by: "hook" }` line (seq 1,
 * at the first event's time) and, for a session that carries `closedHow`, ends with a `closed` line
 * (the last seq, at the last event's time); both are built with `statusLine.build`, so a closed
 * fixture reads ended by the records' one rule. Between them each event is stamped like the recorder
 * stamps it (`v: 2`, `ts` = `now` minus the event's offset, `sessionId`, `seq` 2..n+1 in array order,
 * `pid`) and checked against the stored-event schema; a line that fails, an offset order that runs
 * forwards in time, or a first event that is not `orchestration_began` throws before anything is
 * written. The session id is the oldest event's time plus six random hex characters, so ids sort by
 * age. `reported` fills the first event's root and tag where the event does not carry its own.
 */
export default async function writeSessionLog({
	projectRoot,
	session,
	now,
	reported = {},
}: {
	projectRoot: string;
	session: FixtureSession;
	now: number;
	reported?: Reported;
}): Promise<{ projectKey: string; sessionId: string }> {
	const [first] = session.events;
	if (first === undefined) throw new Error("A fixture session needs at least one event.");
	if (first.kind !== "orchestration_began") {
		throw new Error(`A fixture session must start with orchestration_began, not ${first.kind}.`);
	}

	const oldest = Math.max(...session.events.map((event) => event.offsetMin));
	const newest = Math.min(...session.events.map((event) => event.offsetMin));
	const sessionId = createSessionId({ now: new Date(now - oldest * MINUTE_MS) });
	const pid = session.pid === "live" ? process.pid : await deadPid();

	let previousOffset = Number.POSITIVE_INFINITY;
	const eventLines = session.events.map(({ offsetMin, ...input }, index) => {
		if (offsetMin > previousOffset) {
			throw new Error(`Event ${index + 1} is older than the event before it; offsets must not increase.`);
		}
		previousOffset = offsetMin;

		const fields = index === 0 ? { ...reported, ...input } : input;
		const record = {
			v: SCHEMA_VERSION,
			ts: new Date(now - offsetMin * MINUTE_MS).toISOString(),
			sessionId,
			seq: index + 2,
			pid,
			...fields,
		};

		const checked = schema.safeParse(record);
		if (!checked.success) {
			throw new Error(`Fixture event ${index + 1} (${input.kind}) fails the event schema: ${checked.error.message}`);
		}
		return JSON.stringify(checked.data);
	});

	// The status lines keep `build`'s shape but take the fixture's own seq, so the log reads in order: started, the events, closed.
	const statusLine = (at: number, seq: number, fields: StatusFields): string => {
		const line = { ...build({ logId: sessionId, pid, now: at, fields }), seq };
		const checked = schema.safeParse(line);
		if (!checked.success) throw new Error(`Fixture ${line.kind} line fails the event schema: ${checked.error.message}`);
		return JSON.stringify(checked.data);
	};
	const lines = [
		statusLine(now - oldest * MINUTE_MS, 1, { kind: "started", by: "hook" }),
		...eventLines,
		...(session.closedHow === undefined
			? []
			: [statusLine(now - newest * MINUTE_MS, session.events.length + 2, { kind: "closed", how: session.closedHow })]),
	];

	const paths = await create({ projectRoot });
	await writeFile(join(paths.eventsFolder, `${sessionId}.jsonl`), `${lines.join("\n")}\n`, "utf-8");

	return { projectKey: paths.projectKey, sessionId };
}
