import { describe, expect, it } from "vitest";
import checkNote from "./index.js";

const VALID_TASK = { created: "2026-11-20T09:00:00", updated: "2026-11-22T11:30:00" };

/** The count of entries across the four lists of an answer. */
function entryCount(board: ReturnType<typeof checkNote>): number {
	return board.tasks.length + board.sprints.length + board.epics.length + board.invalid.length;
}

/** The fields the one invalid entry names, in order. */
function issueFields(board: ReturnType<typeof checkNote>): string[] {
	return board.invalid[0].issues.map((issue) => issue.field);
}

describe("checkNote", () => {
	it("puts a task note that matches the contract in tasks", () => {
		const board = checkNote({ address: { kind: "task", place: "todo", slug: "my-task" }, frontmatter: VALID_TASK, body: "# Title\n" });
		expect(board.tasks).toHaveLength(1);
		expect(board.tasks[0]).toMatchObject({ slug: "my-task", place: "todo", title: "Title" });
		expect(entryCount(board)).toBe(1);
	});

	it("reports a task note with a date-only updated, no created and no heading on those fields", () => {
		const board = checkNote({
			address: { kind: "task", place: "backlog", slug: "my-task" },
			frontmatter: { updated: "2026-11-01" },
			body: "no heading",
		});
		expect(board.invalid).toHaveLength(1);
		expect(issueFields(board).sort()).toEqual(["created", "title", "updated"]);
		expect(entryCount(board)).toBe(1);
	});

	it("reports a task slug that is not a slug on slug", () => {
		const board = checkNote({ address: { kind: "task", place: "todo", slug: "My-Task" }, frontmatter: VALID_TASK, body: "# Title\n" });
		expect(board.invalid).toHaveLength(1);
		expect(issueFields(board)).toContain("slug");
		expect(entryCount(board)).toBe(1);
	});

	it("keeps unknown frontmatter keys such as tags", () => {
		const board = checkNote({
			address: { kind: "task", place: "done", slug: "my-task" },
			frontmatter: { ...VALID_TASK, tags: ["a", "b"] },
			body: "# Title\n",
		});
		expect(board.tasks).toHaveLength(1);
		expect(board.tasks[0].frontmatter).toMatchObject({ tags: ["a", "b"] });
		expect(entryCount(board)).toBe(1);
	});

	it("puts a valid sprint in sprints and one with an unknown status on status", () => {
		const frontmatter = { goal: "Ship it", start: "2026-11-01", end: "2026-11-14", status: "active" };
		const valid = checkNote({ address: { kind: "sprint", name: "s1" }, frontmatter, body: "" });
		expect(valid.sprints).toHaveLength(1);
		expect(valid.sprints[0].name).toBe("s1");
		expect(entryCount(valid)).toBe(1);

		const invalid = checkNote({ address: { kind: "sprint", name: "s1" }, frontmatter: { ...frontmatter, status: "open" }, body: "" });
		expect(invalid.invalid).toHaveLength(1);
		expect(issueFields(invalid)).toEqual(["status"]);
		expect(entryCount(invalid)).toBe(1);
	});

	it("puts a valid epic in epics and one with no goal on goal", () => {
		const frontmatter = { title: "Auth", goal: "Let users in", status: "open" };
		const valid = checkNote({ address: { kind: "epic", slug: "auth" }, frontmatter, body: "" });
		expect(valid.epics).toHaveLength(1);
		expect(valid.epics[0].slug).toBe("auth");
		expect(entryCount(valid)).toBe(1);

		const invalid = checkNote({ address: { kind: "epic", slug: "auth" }, frontmatter: { title: "Auth", status: "open" }, body: "" });
		expect(invalid.invalid).toHaveLength(1);
		expect(issueFields(invalid)).toEqual(["goal"]);
		expect(entryCount(invalid)).toBe(1);
	});
});
