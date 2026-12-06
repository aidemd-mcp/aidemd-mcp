import { describe, it, expect } from "vitest";
import type { EndReply } from "@/tools/session/end/types/index.js";
import formatReply from "./index.js";

describe("end formatReply", () => {
	it.each<[EndReply, string]>([
		[{ outcome: "closed", id: "s1" }, "closed s1"],
		[{ outcome: "already-closed", id: "s1" }, "s1 is already closed; nothing changed"],
		[
			{ outcome: "own-session", id: "s1" },
			"refused: s1 is this session's own conversation; it closes through its own window",
		],
		[{ outcome: "unknown", id: "s1" }, "unknown session s1"],
		[{ outcome: "invalid-id", id: "../x", detail: 'Invalid session id "../x"' }, 'invalid id: Invalid session id "../x"'],
		[{ outcome: "failed", id: "s1", detail: "EACCES: permission denied" }, "not closed (EACCES: permission denied)"],
	])("replies exactly for %j", (reply, expected) => {
		expect(formatReply(reply)).toBe(expected);
	});
});
