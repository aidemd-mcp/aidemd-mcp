import { describe, it, expect, vi } from "vitest";

vi.mock("@/service/session/records/close/index.js", () => ({ default: vi.fn() }));
vi.mock("@/tools/session/shared/callerOf/index.js", () => ({
	default: vi.fn(async () => ({ logId: "caller-log", claudeSessionId: "caller-claude" })),
}));

import close from "@/service/session/records/close/index.js";
import endSession from "./index.js";

const input = { sessionId: "20261125T090000000Z-bbbbbb" };

describe("endSession tool failure", () => {
	it("answers not closed with the message instead of throwing", async () => {
		vi.mocked(close).mockRejectedValueOnce(new Error("disk gone"));
		expect(await endSession({ root: "/project", input })).toBe("not closed (disk gone)");
	});

	it("answers not closed with the value when close rejects with a non-Error", async () => {
		vi.mocked(close).mockRejectedValueOnce("disk gone");
		expect(await endSession({ root: "/project", input })).toBe("not closed (disk gone)");
	});

	it("hands close the caller's log id and Claude id", async () => {
		vi.mocked(close).mockResolvedValueOnce({ outcome: "closed", id: input.sessionId });
		await endSession({ root: "/project", input });
		expect(close).toHaveBeenLastCalledWith({
			projectRoot: "/project",
			id: input.sessionId,
			byLogId: "caller-log",
			callerClaudeSessionId: "caller-claude",
		});
	});
});
