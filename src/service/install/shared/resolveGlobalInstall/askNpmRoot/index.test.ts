import { describe, it, expect, vi } from "vitest";

const execState = vi.hoisted(() => ({
	result: null as null | { stdout: string } | { error: Error },
}));

vi.mock("node:child_process", async () => {
	const { promisify } = await import("node:util");
	// Mirrors the real exec's custom promisify shape: resolves { stdout, stderr }.
	const exec = Object.assign(() => undefined, {
		[promisify.custom]: async () => {
			if (execState.result === null) throw new Error("exec result not configured");
			if ("error" in execState.result) throw execState.result.error;
			return { stdout: execState.result.stdout, stderr: "" };
		},
	});
	return { exec };
});

import askNpmRoot from "./index.js";

describe("askNpmRoot", () => {
	it("returns the trimmed global folder", async () => {
		execState.result = { stdout: "/usr/lib/node_modules\n" };

		await expect(askNpmRoot()).resolves.toEqual({ data: "/usr/lib/node_modules" });
	});

	it("returns timed-out when the exec was killed by its timeout", async () => {
		const cause = Object.assign(new Error("timed out"), { killed: true });
		execState.result = { error: cause };

		await expect(askNpmRoot()).resolves.toEqual({
			error: { code: "timed-out", message: "npm root -g did not answer within 10 seconds", cause },
		});
	});

	it("returns npm-unavailable when npm could not be run", async () => {
		const cause = new Error("npm: command not found");
		execState.result = { error: cause };

		await expect(askNpmRoot()).resolves.toEqual({ error: { code: "npm-unavailable", message: "npm could not be run", cause } });
	});

	it("returns no-output when npm printed no folder", async () => {
		execState.result = { stdout: "  \n" };

		await expect(askNpmRoot()).resolves.toEqual({ error: { code: "no-output", message: "npm root -g printed no folder" } });
	});
});
