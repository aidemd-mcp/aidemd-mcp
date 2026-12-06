import { describe, it, expect } from "vitest";
import findHolders from "./index.js";
import type { ConversationStatus } from "@/service/session/records/types/index.js";
import type { SessionLiveness } from "@/types/index.js";

function makeLiveness(lastActivityAt: string | null = "2026-12-06T10:00:00.000Z"): SessionLiveness {
	return {
		state: "working",
		lastActivityAt,
		quietMinutes: 0,
		maybeStuck: false,
		heldBy: null,
		transcriptClosed: false,
	};
}

function makeConversation(overrides: Partial<ConversationStatus> = {}): ConversationStatus {
	return {
		logIds: ["other"],
		currentLogId: "other",
		claudeSessionIds: ["claude-other"],
		state: "open",
		liveness: makeLiveness(),
		...overrides,
	};
}

const caller = { logId: "mine", claudeSessionId: "claude-mine" };

describe("findHolders", () => {
	it("never holds for a closed conversation", () => {
		const closed = makeConversation({ state: "closed", closedHow: "end_hook", liveness: null });
		expect(findHolders({ conversations: [closed], caller })).toEqual([]);
	});

	it("never holds for the caller's own conversation matched by log id", () => {
		const own = makeConversation({ logIds: ["old", "mine"], currentLogId: "mine", claudeSessionIds: ["x"] });
		expect(findHolders({ conversations: [own], caller })).toEqual([]);
	});

	it("never holds for the caller's own conversation matched by Claude id", () => {
		const own = makeConversation({ logIds: ["other"], claudeSessionIds: ["claude-mine"] });
		expect(findHolders({ conversations: [own], caller })).toEqual([]);
	});

	it("does not match by Claude id when the caller has none", () => {
		const other = makeConversation({ claudeSessionIds: ["claude-mine"] });
		const result = findHolders({ conversations: [other], caller: { logId: "mine", claudeSessionId: null } });
		expect(result).toHaveLength(1);
	});

	it("treats a /clear-joined conversation (two Claude ids, one log) as the caller's own", () => {
		const joined = makeConversation({
			logIds: ["mine"],
			currentLogId: "mine",
			claudeSessionIds: ["claude-first", "claude-mine"],
		});
		expect(findHolders({ conversations: [joined], caller })).toEqual([]);
	});

	it("names a conversation with a log by its current log id", () => {
		const [holder] = findHolders({ conversations: [makeConversation()], caller });
		expect(holder.ref).toEqual({ sessionId: "other" });
		expect(holder.logId).toBe("other");
		expect(holder.claudeSessionIds).toEqual(["claude-other"]);
	});

	it("names a presence-only conversation by its Claude id", () => {
		const presenceOnly = makeConversation({ logIds: [], currentLogId: null, claudeSessionIds: ["claude-p"] });
		const [holder] = findHolders({ conversations: [presenceOnly], caller });
		expect(holder.ref).toEqual({ claudeSessionId: "claude-p" });
		expect(holder.logId).toBeNull();
	});

	it("orders by newest activity first, no activity last, then by ref text", () => {
		const older = makeConversation({ currentLogId: "a", logIds: ["a"], liveness: makeLiveness("2026-12-06T09:00:00.000Z") });
		const newer = makeConversation({ currentLogId: "b", logIds: ["b"], liveness: makeLiveness("2026-12-06T11:00:00.000Z") });
		const none = makeConversation({ currentLogId: "c", logIds: ["c"], liveness: makeLiveness(null) });
		const tieZ = makeConversation({ currentLogId: "z", logIds: ["z"], liveness: makeLiveness("2026-12-06T09:00:00.000Z") });
		const result = findHolders({ conversations: [none, tieZ, older, newer], caller });
		expect(result.map((holder) => holder.logId)).toEqual(["b", "a", "z", "c"]);
	});

	it("throws when an open conversation arrives without liveness", () => {
		const broken = makeConversation({ liveness: null });
		expect(() => findHolders({ conversations: [broken], caller })).toThrow(/no liveness/);
	});
});
