import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../runEntry/index.js", () => ({ default: vi.fn() }));

import runEntry from "../runEntry/index.js";
import switchInPlace from "./index.js";

const runMock = vi.mocked(runEntry);
const write = vi.fn();
const writeError = vi.fn();

beforeEach(() => {
	vi.clearAllMocks();
});

describe("switchInPlace", () => {
	it("stops, then starts detached, through the given entry, and reports the switch", async () => {
		runMock.mockResolvedValue(0);
		await expect(switchInPlace({ entry: "/g/index.js", after: "0.27.0", write, writeError })).resolves.toBe(true);
		expect(runMock).toHaveBeenNthCalledWith(1, { entry: "/g/index.js", args: ["observer", "stop"] });
		expect(runMock).toHaveBeenNthCalledWith(2, { entry: "/g/index.js", args: ["observer", "start", "--detach"] });
		expect(write).toHaveBeenCalledWith("Observer switched to version 0.27.0.");
		expect(writeError).not.toHaveBeenCalled();
	});

	it("never starts when the stop failed, and says how to force it", async () => {
		runMock.mockResolvedValueOnce(1);
		await expect(switchInPlace({ entry: "/g/index.js", after: "0.27.0", write, writeError })).resolves.toBe(false);
		expect(runMock).toHaveBeenCalledTimes(1);
		expect(writeError).toHaveBeenCalledWith(
			"Observer not switched: it did not stop (see above). Run aidemd-mcp observer stop --force, then aidemd-mcp observer start --detach.",
		);
		expect(write).not.toHaveBeenCalled();
	});

	it("reports a start that failed", async () => {
		runMock.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
		await expect(switchInPlace({ entry: "/g/index.js", after: "0.27.0", write, writeError })).resolves.toBe(false);
		expect(writeError).toHaveBeenCalledWith(
			"Observer not switched: the new version did not start (see above). Run aidemd-mcp observer start to see why.",
		);
		expect(write).not.toHaveBeenCalled();
	});

	it("never passes --force", async () => {
		runMock.mockResolvedValue(0);
		await switchInPlace({ entry: "/g/index.js", after: "0.27.0", write, writeError });
		expect(runMock.mock.calls.flatMap(([call]) => call.args)).not.toContain("--force");
	});
});
