import { describe, expect, it } from "vitest";
import formatUsage from "./index.js";

describe("formatUsage", () => {
	const usage = formatUsage();

	it("names all three actions with their flags", () => {
		expect(usage).toContain("observer start [--detach] [--port <n>]");
		expect(usage).toContain("observer stop [--force]");
		expect(usage).toContain("observer scan");
	});

	it("names neither the retired view command nor --kanban", () => {
		expect(usage).not.toContain("view");
		expect(usage).not.toContain("--kanban");
	});
});
