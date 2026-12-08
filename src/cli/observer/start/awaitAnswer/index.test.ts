import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/observer/findRunningObserver/index.js", () => ({ default: vi.fn() }));

import findRunningObserver from "@/observer/findRunningObserver/index.js";
import awaitAnswer from "./index.js";

const findMock = vi.mocked(findRunningObserver);
const observer = { address: "http://127.0.0.1:24680", port: 24680, token: "t", pid: 1, version: "0.27.0" };

beforeEach(() => {
	findMock.mockReset();
});

describe("awaitAnswer", () => {
	it("returns the observer once a later probe answers", async () => {
		findMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(observer);
		await expect(awaitAnswer({ timeoutMs: 1000, intervalMs: 1 })).resolves.toBe(observer);
		expect(findMock).toHaveBeenCalledTimes(3);
	});

	it("returns null when nothing answers before the deadline", async () => {
		findMock.mockResolvedValue(null);
		await expect(awaitAnswer({ timeoutMs: 20, intervalMs: 5 })).resolves.toBeNull();
		expect(findMock.mock.calls.length).toBeGreaterThan(1);
	});

	it("probes once with a zero timeout", async () => {
		findMock.mockResolvedValue(null);
		await expect(awaitAnswer({ timeoutMs: 0, intervalMs: 5 })).resolves.toBeNull();
		expect(findMock).toHaveBeenCalledTimes(1);
	});
});
