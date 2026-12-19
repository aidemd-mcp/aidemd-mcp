import { describe, it, expect } from "vitest";
import type { GraphComponent } from "@/types/systemGraph/legacy/index.js";
import findMissingParents from "./index.js";

function make(path: string): GraphComponent {
	const segments = path.split("/");
	return {
		path,
		parent: segments.length > 1 ? segments.slice(0, -1).join("/") : null,
		file: `component/${segments.join("/component/")}/component.aide`,
		page: null,
	};
}

describe("findMissingParents", () => {
	it("reports nothing for a full ladder", () => {
		expect(findMissingParents({ components: [make("a"), make("a/b"), make("a/b/c")] })).toEqual([]);
	});

	it("reports one missing rung", () => {
		expect(findMissingParents({ components: [make("a"), make("a/b/c")] })).toEqual([
			{
				file: "component/a/component/b/component/c/component.aide",
				rule: "missing-parent",
				message: "Component a/b/c sits under a/b, which has no component.aide.",
				component: "a/b/c",
			},
		]);
	});

	it("reports two missing rungs as two faults", () => {
		const faults = findMissingParents({ components: [make("a/b/c")] });
		expect(faults.map((fault) => fault.message)).toEqual([
			"Component a/b/c sits under a, which has no component.aide.",
			"Component a/b/c sits under a/b, which has no component.aide.",
		]);
	});

	it("reports two children under one missing parent once, against the first in path order", () => {
		const faults = findMissingParents({ components: [make("a/z"), make("a/b")] });
		expect(faults).toHaveLength(1);
		expect(faults[0]?.component).toBe("a/b");
	});
});
