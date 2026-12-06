import { describe, expect, it, vi } from "vitest";

vi.mock("@/service/session/records/record/session/resolveConversation/index.js", () => ({
	default: vi.fn(async () => ({ sessionId: "log-9", claudeSessionId: "claude-9" })),
}));

import callerOf from "./index.js";

describe("callerOf", () => {
	it("gives the bound conversation's log id and Claude id", async () => {
		expect(await callerOf()).toEqual({ logId: "log-9", claudeSessionId: "claude-9" });
	});
});
