import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { INDEX_VERSION, parse } from "./index.js";

describe("statusIndex contract", () => {
	it("accepts an empty index and an index of open and closed entries", () => {
		expect(parse({ v: 1, logs: {} })).toEqual({ v: 1, logs: {} });
		const value = {
			v: 1,
			logs: {
				a: { status: "open", size: 120 },
				b: { status: "closed", closedHow: "end_hook", size: 340 },
				c: { status: "closed", closedHow: "other_session", size: 0 },
			},
		};
		expect(parse(value)).toEqual(value);
		expect(INDEX_VERSION).toBe(1);
	});

	it.each([
		["a non-object", "text"],
		["null", null],
		["an array", []],
		["an unknown version", { v: 2, logs: {} }],
		["a missing version", { logs: {} }],
		["a missing logs map", { v: 1 }],
		["an extra top-level key", { v: 1, logs: {}, extra: 1 }],
		["logs as an array", { v: 1, logs: [] }],
		["an unsafe log id", { v: 1, logs: { "../x": { status: "open", size: 1 } } }],
		["a dotted log id", { v: 1, logs: { ".hidden": { status: "open", size: 1 } } }],
		["an unknown status", { v: 1, logs: { a: { status: "gone", size: 1 } } }],
		["a negative size", { v: 1, logs: { a: { status: "open", size: -1 } } }],
		["a fractional size", { v: 1, logs: { a: { status: "open", size: 1.5 } } }],
		["a string size", { v: 1, logs: { a: { status: "open", size: "1" } } }],
		["a closed entry with no closedHow", { v: 1, logs: { a: { status: "closed", size: 1 } } }],
		["an unknown closedHow", { v: 1, logs: { a: { status: "closed", closedHow: "quiet", size: 1 } } }],
		["closedHow on an open entry", { v: 1, logs: { a: { status: "open", closedHow: "end_hook", size: 1 } } }],
		["an extra entry key", { v: 1, logs: { a: { status: "open", size: 1, extra: true } } }],
	])("rejects %s", (_name, value) => {
		expect(parse(value)).toBeNull();
	});

	it("keeps every status module off zod: the hook calls them (brief commitment 150)", () => {
		const shared = path.resolve(__dirname, "..");
		const files = [
			"statusIndex/index.ts",
			"statusIndex/readIndex/index.ts",
			"statusIndex/writeIndex/index.ts",
			"statusIndex/updateEntry/index.ts",
			"locateLog/index.ts",
			"readStatus/index.ts",
			"readStatus/scanNewestStatus/index.ts",
			"createLog/index.ts",
			"appendStatus/index.ts",
		];
		for (const file of files) {
			const source = readFileSync(path.join(shared, file), "utf-8");
			expect(source, file).not.toMatch(/from\s+["']zod/);
			expect(source, file).not.toMatch(/shared\/schema\//);
		}
	});
});
