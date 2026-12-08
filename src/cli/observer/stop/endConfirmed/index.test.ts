import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

vi.mock("@/observer/findRunningObserver/index.js", () => ({ default: vi.fn() }));
vi.mock("@/observer/shared/awaitExit/index.js", () => ({ default: vi.fn() }));

import findRunningObserver from "@/observer/findRunningObserver/index.js";
import awaitExit from "@/observer/shared/awaitExit/index.js";
import endConfirmed from "./index.js";

const findMock = vi.mocked(findRunningObserver);
const awaitExitMock = vi.mocked(awaitExit);
const observer = { address: "http://127.0.0.1:24680", port: 24680, token: "t", pid: 4242, version: "0.27.0" };

describe("endConfirmed", () => {
	let killSpy: MockInstance<typeof process.kill>;

	beforeEach(() => {
		vi.clearAllMocks();
		killSpy = vi.spyOn(process, "kill").mockImplementation(() => true);
	});

	afterEach(() => {
		killSpy.mockRestore();
	});

	it("ends the confirmed process once and answers ended when it exits", async () => {
		findMock.mockResolvedValue({ ...observer });
		awaitExitMock.mockResolvedValue(true);
		await expect(endConfirmed({ observer })).resolves.toBe("ended");
		expect(killSpy).toHaveBeenCalledTimes(1);
		expect(killSpy).toHaveBeenCalledWith(4242);
		expect(awaitExitMock).toHaveBeenCalledWith({ pid: 4242, timeoutMs: 3_000, intervalMs: 100 });
	});

	it("answers survived when the confirmed process is still alive", async () => {
		findMock.mockResolvedValue({ ...observer });
		awaitExitMock.mockResolvedValue(false);
		await expect(endConfirmed({ observer })).resolves.toBe("survived");
		expect(killSpy).toHaveBeenCalledTimes(1);
	});

	it("counts a kill that throws because the process already exited as ended", async () => {
		findMock.mockResolvedValue({ ...observer });
		killSpy.mockImplementation(() => {
			throw new Error("ESRCH");
		});
		awaitExitMock.mockResolvedValue(true);
		await expect(endConfirmed({ observer })).resolves.toBe("ended");
	});

	it.each([
		["nothing answers", null],
		["the same pid answers on another port", { ...observer, port: 24681 }],
		["another pid answers", { ...observer, pid: 9999 }],
	])("answers unconfirmed and signals nothing when %s", async (_label, current) => {
		findMock.mockResolvedValue(current);
		await expect(endConfirmed({ observer })).resolves.toBe("unconfirmed");
		expect(killSpy).not.toHaveBeenCalled();
		expect(awaitExitMock).not.toHaveBeenCalled();
	});
});
