import { describe, it, expect } from "vitest";
import { TASK_STATUSES } from "@/service/session/records/shared/schema/index.js";
import TASK_STATUS_LABELS from "./index.js";

describe("TASK_STATUS_LABELS", () => {
	it("has exactly the task statuses as keys, in their order", () => {
		expect(Object.keys(TASK_STATUS_LABELS)).toEqual([...TASK_STATUSES]);
	});

	it("pins every status label", () => {
		expect(Object.entries(TASK_STATUS_LABELS)).toEqual([
			["backlog", "Backlog"],
			["todo", "Todo"],
			["in-progress", "In Progress"],
			["in-review", "In Review"],
			["done", "Done"],
			["archived", "Archived"],
		]);
	});
});
