import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/service/session/records/openConversation/index.js", () => ({ default: vi.fn(async () => ({})) }));
vi.mock("@/service/session/records/endConversation/index.js", () => ({ default: vi.fn(async () => ({})) }));
vi.mock("@/service/session/records/reopenConversation/index.js", () => ({ default: vi.fn(async () => ({})) }));
vi.mock("@/service/session/records/noteCompaction/index.js", () => ({ default: vi.fn(async () => ({})) }));
vi.mock("@/service/session/records/joinClear/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/session/records/shared/resolveLogId/index.js", () => ({ default: vi.fn(async () => "log-1") }));

import openConversation from "@/service/session/records/openConversation/index.js";
import endConversation from "@/service/session/records/endConversation/index.js";
import reopenConversation from "@/service/session/records/reopenConversation/index.js";
import noteCompaction from "@/service/session/records/noteCompaction/index.js";
import joinClear from "@/service/session/records/joinClear/index.js";
import runStatusStep from "./index.js";

const BASE = { projectKey: "proj", claudeSessionId: "claude-aaaa", claudePid: 31456 };
const IDS = { projectKey: "proj", claudeSessionId: "claude-aaaa" };
const ops = [openConversation, endConversation, reopenConversation, noteCompaction, joinClear];

beforeEach(() => {
	vi.clearAllMocks();
});

describe("runStatusStep", () => {
	it("opens the conversation for open", async () => {
		await runStatusStep({ ...BASE, step: "open" });

		expect(openConversation).toHaveBeenCalledWith(IDS);
		expect(joinClear).not.toHaveBeenCalled();
	});

	it("joins a clear by the process id and opens nothing when it joined", async () => {
		vi.mocked(joinClear).mockResolvedValueOnce({ outcome: "joined", logId: "log-1" });

		await runStatusStep({ ...BASE, step: "clear" });

		expect(joinClear).toHaveBeenCalledWith({ ...IDS, claudePid: 31456 });
		expect(openConversation).not.toHaveBeenCalled();
	});

	it("opens nothing when the clear was already joined", async () => {
		vi.mocked(joinClear).mockResolvedValueOnce({ outcome: "already-joined", logId: "log-1" });

		await runStatusStep({ ...BASE, step: "clear" });

		expect(openConversation).not.toHaveBeenCalled();
	});

	it("opens the new id's own log when the clear finds no source", async () => {
		vi.mocked(joinClear).mockResolvedValueOnce({ outcome: "no-source" });

		await runStatusStep({ ...BASE, claudePid: null, step: "clear" });

		expect(joinClear).toHaveBeenCalledWith({ ...IDS, claudePid: null });
		expect(openConversation).toHaveBeenCalledWith(IDS);
	});

	it("opens nothing when joining the clear failed", async () => {
		vi.mocked(joinClear).mockResolvedValueOnce({ outcome: "failed" });

		await runStatusStep({ ...BASE, step: "clear" });

		expect(openConversation).not.toHaveBeenCalled();
	});

	it("notes a compaction", async () => {
		await runStatusStep({ ...BASE, step: "compacted" });

		expect(noteCompaction).toHaveBeenCalledWith(IDS);
	});

	it("closes the conversation", async () => {
		await runStatusStep({ ...BASE, step: "close" });

		expect(endConversation).toHaveBeenCalledWith(IDS);
	});

	it.each([
		["reopen-prompt", "prompt"],
		["reopen-tool", "tool_call"],
	] as const)("%s reopens the resolved log by %s", async (step, by) => {
		await runStatusStep({ ...BASE, step });

		expect(reopenConversation).toHaveBeenCalledWith({ projectKey: "proj", logId: "log-1", by });
	});

	it("does nothing for none", async () => {
		await runStatusStep({ ...BASE, step: "none" });

		for (const op of ops) expect(op).not.toHaveBeenCalled();
	});

	it("swallows a rejection", async () => {
		vi.mocked(openConversation).mockRejectedValueOnce(new Error("boom"));

		await expect(runStatusStep({ ...BASE, step: "open" })).resolves.toBeUndefined();
	});
});
