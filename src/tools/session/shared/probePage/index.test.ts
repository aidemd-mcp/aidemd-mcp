import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/observer/findRunningObserver/index.js", () => ({ default: vi.fn() }));
vi.mock("@/service/session/records/shared/readObserverRecord/index.js", () => ({ default: vi.fn() }));
vi.mock("@/tools/session/shared/callerOf/index.js", () => ({ default: vi.fn() }));

import findRunningObserver from "@/observer/findRunningObserver/index.js";
import readObserverRecord from "@/service/session/records/shared/readObserverRecord/index.js";
import callerOf from "@/tools/session/shared/callerOf/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import probePage from "./index.js";

const mockFind = vi.mocked(findRunningObserver);
const mockRecord = vi.mocked(readObserverRecord);
const mockCaller = vi.mocked(callerOf);
const root = process.cwd();
const TOKEN = "t".repeat(64);

beforeEach(() => {
	vi.clearAllMocks();
	mockCaller.mockResolvedValue({ logId: "log-1", claudeSessionId: null });
});

afterEach(() => {
	vi.useRealTimers();
});

describe("probePage", () => {
	it("answers the caller's session link when the observer runs", async () => {
		mockFind.mockResolvedValue({ address: "http://127.0.0.1:9", port: 9, token: TOKEN, pid: 1, version: "1.0.0" });

		const page = await probePage({ projectRoot: root });

		const { projectKey } = resolve({ projectRoot: root });
		expect(page.running).toBe(true);
		if (page.running) {
			expect(page.link).toContain("http://127.0.0.1:9");
			expect(page.link).toContain(projectKey);
			expect(page.link).toContain("log-1");
			expect(page.link).toContain(TOKEN);
		}
	});

	it("answers not running with no record", async () => {
		mockFind.mockResolvedValue(null);
		expect(await probePage({ projectRoot: root })).toEqual({ running: false });
	});

	it("answers not running when the record's port does not answer", async () => {
		const actual = await vi.importActual<typeof import("@/observer/findRunningObserver/index.js")>(
			"@/observer/findRunningObserver/index.js",
		);
		mockFind.mockImplementation(actual.default);
		mockRecord.mockResolvedValue({ address: "http://127.0.0.1:1", port: 1, token: TOKEN, pid: process.pid, version: "1.0.0" });

		expect(await probePage({ projectRoot: root })).toEqual({ running: false });
		expect(mockRecord).toHaveBeenCalledTimes(1);
	});

	it("answers not running when the lookup throws", async () => {
		mockFind.mockRejectedValue(new Error("boom"));
		expect(await probePage({ projectRoot: root })).toEqual({ running: false });
	});

	it("answers not running once 300 ms pass without an answer", async () => {
		vi.useFakeTimers();
		mockFind.mockReturnValue(new Promise(() => {}));

		const pending = probePage({ projectRoot: root });
		await vi.advanceTimersByTimeAsync(299);
		let settled = false;
		void pending.then(() => {
			settled = true;
		});
		await vi.advanceTimersByTimeAsync(0);
		expect(settled).toBe(false);

		await vi.advanceTimersByTimeAsync(1);
		expect(await pending).toEqual({ running: false });
	});
});
