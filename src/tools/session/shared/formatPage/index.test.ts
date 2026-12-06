import { describe, expect, it } from "vitest";
import formatPage from "./index.js";

describe("formatPage", () => {
	it("gives the link when the page runs", () => {
		expect(formatPage({ page: { running: true, link: "http://127.0.0.1:1/x" } })).toBe("page: http://127.0.0.1:1/x");
	});

	it("says not running otherwise", () => {
		expect(formatPage({ page: { running: false } })).toBe("page: not running");
	});
});
