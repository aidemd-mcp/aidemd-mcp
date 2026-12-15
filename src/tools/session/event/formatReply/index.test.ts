import { describe, it, expect } from "vitest";
import type { RecordOutcome } from "@/service/session/records/types/index.js";
import parseSessionTag from "@/service/session/records/shared/parseSessionTag/index.js";
import formatReply from "./index.js";

const SESSION_ID = "2026-11-25T10-00-00Z-ab12";
const TAG = `[observer-session ${SESSION_ID}]`;
const CLEAN = "clean: no other session of this project is open";
const NO_PAGE = "page: not running";
const MOVE = "refused: a move is recorded by aide_move itself, never reported; nothing recorded";
const ALLOW = "refused: a folder allow is recorded by aide_allow_path_read itself, never reported; nothing recorded";
const START ="refused: aide_orchestration_begin records that this session ran /aide; nothing recorded";

const clean = { verdict: { verdict: "clean" as const }, holders: [], page: { running: false as const } };

function outcome(fields: Partial<RecordOutcome> & Pick<RecordOutcome, "logged">): RecordOutcome {
	return { delivered: false, reopened: false, sessionId: SESSION_ID, ...fields };
}

describe("formatReply", () => {
	it.each([
		[outcome({ logged: "written", delivered: true }), `recorded; page received it; ${CLEAN}; ${NO_PAGE} ${TAG}`],
		[outcome({ logged: "written" }), `recorded; page did not receive it; ${CLEAN}; ${NO_PAGE} ${TAG}`],
		[
			outcome({ logged: "write-failed", detail: "disk full" }),
			`not recorded (disk full); page did not receive it; ${CLEAN}; ${NO_PAGE} ${TAG}`,
		],
		[outcome({ logged: "write-failed" }), `not recorded; page did not receive it; ${CLEAN}; ${NO_PAGE} ${TAG}`],
		[
			outcome({ logged: "invalid", detail: "kind: bad" }),
			`not recorded: invalid event (kind: bad); ${CLEAN}; ${NO_PAGE} ${TAG}`,
		],
		[outcome({ logged: "invalid" }), `not recorded: invalid event; ${CLEAN}; ${NO_PAGE} ${TAG}`],
		[outcome({ logged: "start-refused" }), `${START}; ${CLEAN}; ${NO_PAGE} ${TAG}`],
		[outcome({ logged: "move-refused" }), `${MOVE}; ${CLEAN}; ${NO_PAGE} ${TAG}`],
		[outcome({ logged: "allow-refused" }), `${ALLOW}; ${CLEAN}; ${NO_PAGE} ${TAG}`],
	])("renders the exact line for %j", (given, expected) => {
		expect(formatReply({ outcome: given, ...clean })).toBe(expected);
	});

	it("puts the reopened clause right after the record part", () => {
		const reply = formatReply({ outcome: outcome({ logged: "written", reopened: true }), ...clean });

		expect(reply).toBe(`recorded; reopened this closed session; page did not receive it; ${CLEAN}; ${NO_PAGE} ${TAG}`);
	});

	it("renders an ERROR verdict and the page link after the delivery clause", () => {
		const reply = formatReply({
			outcome: outcome({ logged: "written", delivered: true }),
			verdict: { verdict: "error", cause: "boom" },
			holders: [],
			page: { running: true, link: "http://127.0.0.1:1/x" },
		});

		expect(reply).toBe(
			`recorded; page received it; ERROR: the session records could not be read (boom); the check did not run; page: http://127.0.0.1:1/x ${TAG}`,
		);
	});

	it.each(["written", "write-failed", "invalid", "start-refused", "move-refused", "allow-refused"] as const)(
		"%s reply ends with a tag the hook reads back",
		(logged) => {
			const reply = formatReply({ outcome: outcome({ logged, reopened: true }), ...clean });

			expect(reply.endsWith(TAG)).toBe(true);
			expect(parseSessionTag(reply)).toBe(SESSION_ID);
		},
	);
});
