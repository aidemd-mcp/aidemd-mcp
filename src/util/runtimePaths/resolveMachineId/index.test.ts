import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import resolveMachineId from "./index.js";
import resolveRoot from "../resolveRoot/index.js";
import resolveTelemetry from "../resolveTelemetry/index.js";

const home = path.resolve("aide-machine-id-home");

beforeEach(() => {
	vi.stubEnv("AIDEMD_HOME", home);
});

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("resolveMachineId", () => {
	it("resolves the file to <AIDEMD_HOME>/machine-id", () => {
		expect(resolveMachineId()).toEqual({ file: path.join(home, "machine-id") });
	});

	it("puts the file in the per-user root, beside observer.json and the telemetry setting file", () => {
		const { root, observerFile } = resolveRoot();
		const { file } = resolveMachineId();

		expect(path.dirname(file)).toBe(root);
		expect(path.dirname(file)).toBe(path.dirname(observerFile));
		expect(path.dirname(file)).toBe(path.dirname(resolveTelemetry().settingFile));
	});

	it("touches no disk", () => {
		resolveMachineId();

		expect(existsSync(home)).toBe(false);
	});

	it("answers the same for every call, with no project segment", () => {
		expect(resolveMachineId()).toEqual(resolveMachineId());
	});
});
