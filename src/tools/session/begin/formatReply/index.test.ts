import { describe, it, expect } from "vitest";
import formatReply from "./index.js";

const clean = { verdict: "clean" } as const;
const notRunning = { running: false } as const;

describe("formatReply", () => {
	it("joins the begin part, the verdict, the page and the tag for a first begin", () => {
		expect(formatReply({ begin: { outcome: "recorded" }, verdict: clean, holders: [], page: notRunning, sessionId: "s1" })).toBe(
			"orchestration began; clean: no other session of this project is open; page: not running [observer-session s1]",
		);
	});

	it("says a repeat recorded nothing", () => {
		const reply = formatReply({
			begin: { outcome: "already-began" },
			verdict: clean,
			holders: [],
			page: { running: true, link: "http://127.0.0.1:1/x" },
			sessionId: "s1",
		});

		expect(reply).toBe(
			"orchestration already began in this session; nothing recorded; clean: no other session of this project is open; page: http://127.0.0.1:1/x [observer-session s1]",
		);
	});

	it("names the failure detail when the write failed", () => {
		const reply = formatReply({
			begin: { outcome: "write-failed", detail: "disk full" },
			verdict: { verdict: "error", cause: "UNREADABLE: x" },
			holders: [],
			page: notRunning,
			sessionId: "s1",
		});

		expect(reply).toBe(
			"not recorded (disk full); ERROR: the session records could not be read (UNREADABLE: x); the check did not run; page: not running [observer-session s1]",
		);
	});
});
