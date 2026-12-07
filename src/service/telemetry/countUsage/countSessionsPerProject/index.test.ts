import { describe, it, expect } from "vitest";
import type { SessionEvents } from "../../types/index.js";
import countSessionsPerProject from "./index.js";

const session = (sessionId: string, project: number): SessionEvents => ({ sessionId, project, events: [] });

describe("countSessionsPerProject", () => {
	it("gives an empty list for no sessions", () => {
		expect(countSessionsPerProject({ sessions: [] })).toEqual([]);
	});

	it("gives one count per project for three sessions over two projects", () => {
		const counts = countSessionsPerProject({ sessions: [session("a", 1), session("b", 2), session("c", 1)] });
		expect([...counts].sort()).toEqual([1, 2]);
	});

	it("carries no project number into its result", () => {
		expect(countSessionsPerProject({ sessions: [session("a", 424242)] })).toEqual([1]);
	});
});
