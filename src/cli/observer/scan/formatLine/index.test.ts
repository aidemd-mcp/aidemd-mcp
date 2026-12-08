import { describe, expect, it } from "vitest";
import formatLine from "./index.js";

describe("formatLine", () => {
	it("words a free port", () => {
		expect(formatLine({ port: 24680, state: { kind: "free" }, recordPort: null })).toBe("24680  free");
	});

	it("words another program", () => {
		expect(formatLine({ port: 24681, state: { kind: "other" }, recordPort: 24680 })).toBe("24681  in use by another program");
	});

	it("words an observer with its version and process", () => {
		expect(formatLine({ port: 24680, state: { kind: "observer", version: "0.27.0", pid: 4242 }, recordPort: null })).toBe(
			"24680  observer 0.27.0, process 4242",
		);
	});

	it("marks the recorded observer", () => {
		expect(formatLine({ port: 24680, state: { kind: "observer", version: "0.27.0", pid: 4242 }, recordPort: 24680 })).toBe(
			"24680  observer 0.27.0, process 4242 (the recorded observer)",
		);
	});

	it("says unknown for a process id the observer did not give", () => {
		expect(formatLine({ port: 24680, state: { kind: "observer", version: "0.20.0", pid: null }, recordPort: 24680 })).toBe(
			"24680  observer 0.20.0, process unknown (the recorded observer)",
		);
	});

	it("words an observer that would not answer our token", () => {
		expect(formatLine({ port: 24682, state: { kind: "observer", version: null, pid: null }, recordPort: 24680 })).toBe(
			"24682  observer, not answering this user's token",
		);
	});
});
