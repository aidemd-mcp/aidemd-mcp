import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/service/session/records/readLog/index.js", () => ({ default: vi.fn() }));

import readLog from "@/service/session/records/readLog/index.js";
import describeHolders from "./index.js";
import type { Holder } from "@/service/session/types/index.js";

const mockRead = vi.mocked(readLog);
const root = process.cwd();

function makeHolder(logId: string | null): Holder {
	return {
		ref: logId === null ? { claudeSessionId: "claude-1" } : { sessionId: logId },
		logId,
		claudeSessionIds: [],
		liveness: { state: "working", lastActivityAt: null, quietMinutes: 0, maybeStuck: false, heldBy: null, transcriptClosed: false },
	};
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe("describeHolders", () => {
	it("gives nulls to a holder with no log and does not read", async () => {
		const [described] = await describeHolders({ projectRoot: root, holders: [makeHolder(null)] });
		expect(described).toMatchObject({ pipeline: null, phase: null });
		expect(mockRead).not.toHaveBeenCalled();
	});

	it("gives nulls when the log is missing, unreadable or throws", async () => {
		mockRead.mockResolvedValueOnce(null);
		mockRead.mockResolvedValueOnce({ unreadable: true, events: [] } as never);
		mockRead.mockRejectedValueOnce(new Error("boom"));

		const described = await describeHolders({
			projectRoot: root,
			holders: [makeHolder("a"), makeHolder("b"), makeHolder("c")],
		});

		expect(described.map(({ pipeline, phase }) => [pipeline, phase])).toEqual([
			[null, null],
			[null, null],
			[null, null],
		]);
	});

	it("takes the pipeline and open phase from the log's events", async () => {
		mockRead.mockResolvedValue({
			unreadable: false,
			events: [{ seq: 1, kind: "pipeline_started", pipeline: "feature" }],
		} as never);

		const [described] = await describeHolders({ projectRoot: root, holders: [makeHolder("a")] });

		expect(described.pipeline).toBe("feature");
		expect(described.logId).toBe("a");
	});
});
