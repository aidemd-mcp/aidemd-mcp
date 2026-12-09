import { describe, expect, it } from "vitest";
import type { TaskNote } from "@/observer/page/types/index.js";
import buildFormatBlock from "./index.js";

const READABLE: Extract<TaskNote["task"], { state: "readable" }> = {
	state: "readable",
	slug: "fix-it",
	column: "todo",
	title: "Fix it",
	priority: "p2",
	tags: [],
	inSession: false,
};

describe("buildFormatBlock", () => {
	it("is null for an unreadable task", () => {
		expect(buildFormatBlock({ task: { state: "unreadable", slug: "fix-it", column: "todo", reason: "no frontmatter", inSession: false } })).toBeNull();
	});

	it("is null for a readable task with no issues", () => {
		expect(buildFormatBlock({ task: READABLE })).toBeNull();
	});

	it("is null for a readable task with an empty issue list", () => {
		expect(buildFormatBlock({ task: { ...READABLE, contractIssues: [] } })).toBeNull();
	});

	it("is one list block with a field: message item per issue, in order", () => {
		const task = {
			...READABLE,
			contractIssues: [
				{ field: "created", message: "Invalid input: expected string, received undefined" },
				{ field: "priority", message: 'Invalid option: expected one of "p0"|"p1"|"p2"|"p3"' },
			],
		};
		expect(buildFormatBlock({ task })).toEqual({
			heading: "brain-md format",
			icon: "error",
			badge: { text: "Not brain-md format", tone: "warn" },
			type: "list",
			items: ["created: Invalid input: expected string, received undefined", 'priority: Invalid option: expected one of "p0"|"p1"|"p2"|"p3"'],
		});
	});
});
