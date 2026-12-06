import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/service/session/check/index.js", () => ({ default: vi.fn() }));
vi.mock("@/tools/session/shared/callerOf/index.js", () => ({ default: vi.fn() }));
vi.mock("@/tools/session/shared/describeHolders/index.js", () => ({ default: vi.fn() }));

import check from "@/service/session/check/index.js";
import callerOf from "@/tools/session/shared/callerOf/index.js";
import describeHolders from "@/tools/session/shared/describeHolders/index.js";
import runCheck from "./index.js";

const mockCheck = vi.mocked(check);
const mockDescribe = vi.mocked(describeHolders);
const caller = { logId: "log-1", claudeSessionId: null };
const root = process.cwd();

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(callerOf).mockResolvedValue(caller);
});

describe("runCheck", () => {
	it("checks for the caller and describes no holder on a clean verdict", async () => {
		mockCheck.mockResolvedValue({ verdict: "clean" });

		expect(await runCheck({ projectRoot: root })).toEqual({ verdict: { verdict: "clean" }, holders: [] });
		expect(mockCheck).toHaveBeenCalledWith({ projectRoot: root, caller });
		expect(mockDescribe).not.toHaveBeenCalled();
	});

	it("describes the holders of a halt", async () => {
		const holder = { ref: { sessionId: "x" }, logId: "x", claudeSessionIds: [], liveness: {} } as never;
		const described = [{ ...(holder as object), pipeline: "p", phase: null }] as never;
		mockCheck.mockResolvedValue({ verdict: "halt", holders: [holder] });
		mockDescribe.mockResolvedValue(described);

		const result = await runCheck({ projectRoot: root });

		expect(mockDescribe).toHaveBeenCalledWith({ projectRoot: root, holders: [holder] });
		expect(result.holders).toBe(described);
	});

	it("passes an error verdict through with no holders", async () => {
		mockCheck.mockResolvedValue({ verdict: "error", cause: "c" });
		expect(await runCheck({ projectRoot: root })).toEqual({ verdict: { verdict: "error", cause: "c" }, holders: [] });
	});
});
