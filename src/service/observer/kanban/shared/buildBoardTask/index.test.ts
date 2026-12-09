import { describe, expect, it } from "vitest";
import buildBoardTask from "./index.js";

/** The two frontmatter fields the board contract requires of every task note. */
const REQUIRED = { created: "2026-11-20T09:00:00", updated: "2026-11-22T11:30:00" };

/** Builds a task from a mapping and body with fixed slug, column and session flag. */
function build(data: Record<string, unknown>, body = "# Title\n") {
	return buildBoardTask({ slug: "my-task", column: "todo", data, body, inSession: false });
}

describe("buildBoardTask", () => {
	it("builds the readable task from a full mapping that matches the contract, with no mark and no issues", () => {
		expect(
			build({
				priority: "p1",
				type: "feature",
				tags: ["a"],
				...REQUIRED,
				sprint: "s1",
				epic: "auth",
				"blocked-by": ["x"],
				related: ["y"],
				target: "2026-12-01",
			}),
		).toEqual({
			state: "readable",
			slug: "my-task",
			column: "todo",
			title: "Title",
			priority: "p1",
			type: "feature",
			tags: ["a"],
			updated: "2026-11-22T11:30:00",
			created: "2026-11-20T09:00:00",
			inSession: false,
			sprint: "s1",
			epic: "auth",
			blockedBy: ["x"],
			related: ["y"],
			target: "2026-12-01",
		});
	});

	it("shows a note that fails the contract exactly as the lenient reading shows it, with the mark and the reasons", () => {
		expect(
			build({
				priority: "p1",
				type: "feature",
				tags: ["a"],
				updated: "2026-11-22T11:30:00",
				created: "2026-11-20T09:00:00",
				sprint: "s1",
				epic: "auth",
				"blocked-by": ["x"],
				related: "y",
				target: "2026-12-01",
			}),
		).toEqual({
			state: "readable",
			slug: "my-task",
			column: "todo",
			title: "Title",
			priority: "p1",
			type: "feature",
			tags: ["a"],
			updated: "2026-11-22T11:30:00",
			created: "2026-11-20T09:00:00",
			inSession: false,
			sprint: "s1",
			epic: "auth",
			blockedBy: ["x"],
			related: ["y"],
			target: "2026-12-01",
			marks: ["off-format"],
			contractIssues: [{ field: "related", message: "Invalid input: expected array, received string" }],
		});
	});

	it("leaves out every optional field when absent, defaults the priority and carries the missing-frontmatter reason", () => {
		expect(build({}, "no heading")).toEqual({
			state: "readable",
			slug: "my-task",
			column: "todo",
			title: "my-task",
			priority: "p2",
			tags: [],
			inSession: false,
			marks: ["off-format"],
			contractIssues: [{ field: "path", message: "Not a task note: it has no frontmatter." }],
		});
	});

	it("reads no priority on a note that matches the contract as p2, with no issue", () => {
		const task = build(REQUIRED);
		expect(task).toMatchObject({ priority: "p2" });
		expect(task).not.toHaveProperty("marks");
		expect(task).not.toHaveProperty("contractIssues");
	});

	it("shows a priority the contract does not accept as p2 and carries a priority issue", () => {
		expect(build({ ...REQUIRED, priority: "high" })).toMatchObject({
			priority: "p2",
			marks: ["off-format"],
			contractIssues: [{ field: "priority", message: 'Invalid option: expected one of "p0"|"p1"|"p2"|"p3"' }],
		});
	});

	it("renders YAML dates for display and reports them against the contract", () => {
		expect(
			build({ updated: new Date("2026-11-22T11:30:00Z"), created: new Date("2026-11-20T09:00:00Z"), target: new Date("2026-12-01T00:00:00Z") }),
		).toMatchObject({
			updated: "2026-11-22T11:30:00",
			created: "2026-11-20T09:00:00",
			target: "2026-12-01",
			marks: ["off-format"],
		});
	});

	it("takes the title from the first line when it is a # heading, CRLF included", () => {
		expect(build(REQUIRED, "\r\n# Real title  \r\nmore")).toMatchObject({ title: "Real title" });
	});

	it("shows the slug as the title when the first non-blank line is not a # heading, and carries a title issue", () => {
		expect(build(REQUIRED, "intro\r\n# Real title  \r\nmore")).toMatchObject({
			title: "my-task",
			marks: ["off-format"],
			contractIssues: [{ field: "title", message: "The body has no `# ` title heading as its first line" }],
		});
	});

	it("passes the session flag and column through", () => {
		expect(buildBoardTask({ slug: "s", column: "archive", data: {}, body: "", inSession: true })).toMatchObject({
			column: "archive",
			inSession: true,
		});
	});
});
