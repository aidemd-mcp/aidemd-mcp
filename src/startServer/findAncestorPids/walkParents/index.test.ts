import { describe, it, expect } from "vitest";
import walkParents from "./index.js";

describe("walkParents", () => {
	it("returns the ancestors nearest first and leaves the pid itself out", () => {
		const parents = new Map([[10, 9], [9, 8], [8, 7]]);

		expect(walkParents({ pid: 10, parents })).toEqual([9, 8, 7]);
	});

	it("keeps a cmd.exe-style wrapper in the chain", () => {
		// server -> cmd.exe shim -> claude.exe (window) -> outer claude.exe
		const parents = new Map([[500, 400], [400, 300], [300, 200], [200, 100]]);

		expect(walkParents({ pid: 500, parents })).toEqual([400, 300, 200, 100]);
	});

	it("stops at a missing parent", () => {
		const parents = new Map([[10, 9]]);

		expect(walkParents({ pid: 10, parents })).toEqual([9]);
	});

	it("returns an empty chain for a pid with no entry", () => {
		expect(walkParents({ pid: 10, parents: new Map() })).toEqual([]);
	});

	it("stops at pid 0 without including it", () => {
		const parents = new Map([[10, 9], [9, 0]]);

		expect(walkParents({ pid: 10, parents })).toEqual([9]);
	});

	it("stops when a parent was already seen (a cycle)", () => {
		const parents = new Map([[10, 9], [9, 8], [8, 9]]);

		expect(walkParents({ pid: 10, parents })).toEqual([9, 8]);
	});

	it("stops when a process is its own parent", () => {
		expect(walkParents({ pid: 10, parents: new Map([[10, 10]]) })).toEqual([]);
	});

	it("stops after 16 steps", () => {
		const parents = new Map<number, number>();
		for (let pid = 1; pid <= 40; pid++) parents.set(pid, pid + 1);

		const chain = walkParents({ pid: 1, parents });

		expect(chain).toHaveLength(16);
		expect(chain[0]).toBe(2);
		expect(chain[15]).toBe(17);
	});
});
