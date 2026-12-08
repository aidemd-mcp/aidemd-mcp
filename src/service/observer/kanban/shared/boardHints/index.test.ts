import { describe, expect, it } from "vitest";
import type { BoardUnavailable } from "@/service/observer/kanban/types/index.js";
import boardHints from "./index.js";

describe("boardHints", () => {
	it.each(Object.keys(boardHints) as BoardUnavailable["reason"][])("has a non-empty hint for %s", (reason) => {
		expect(boardHints[reason].trim().length).toBeGreaterThan(0);
	});

	it.each(["no-brain-config", "brain-config-unreadable", "no-kanban-field", "unsupported-source"] as const)(
		"%s routes to the brain config",
		(reason) => {
			expect(boardHints[reason]).toContain("brain config");
			expect(boardHints[reason]).not.toContain("/aide:");
		},
	);

	it("points the malformed-field hint at asking /aide to set up the brain config", () => {
		expect(boardHints["kanban-field-malformed"]).toContain("Asking /aide to set up the brain config");
		expect(boardHints["kanban-field-malformed"]).not.toContain("/aide:");
	});

	it("names no removed /aide:* command in any hint", () => {
		for (const hint of Object.values(boardHints)) {
			expect(hint).not.toContain("/aide:");
		}
	});

	it("points the missing-folder hint at the brain config's kanban path", () => {
		expect(boardHints["kanban-folder-missing"]).toContain("the kanban field's path in the brain config");
	});

	it("offers no removed command-line override in any hint", () => {
		for (const hint of Object.values(boardHints)) {
			expect(hint).not.toContain("--kanban");
			expect(hint).not.toContain("aidemd-mcp view");
		}
	});

	it("calls the folder named after the tag the project folder, never the board folder", () => {
		expect(boardHints["board-folder-missing"]).toContain("project folder");
		expect(boardHints["board-folder-missing"]).not.toContain("board folder");
	});
});
