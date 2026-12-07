import { describe, it, expect } from "vitest";
import { toolNames } from "@aidemd-mcp/telemetry-contract";
import mapToolCalls from "./index.js";

describe("mapToolCalls", () => {
	it("keeps registered names and sums every other name into unknown", () => {
		const mapped = mapToolCalls({ aide_read: 40, made_up: 2, unknown: 1 });
		expect(mapped.aide_read).toBe(40);
		expect(mapped.unknown).toBe(3);
		expect(mapped).not.toHaveProperty("made_up");
	});

	it("counts a retired aide_observer_event name as unknown with no mapping to the new key", () => {
		const mapped = mapToolCalls({ aide_observer_event: 5, aide_session_event: 2 });
		expect(mapped.unknown).toBe(5);
		expect(mapped.aide_session_event).toBe(2);
		expect(mapped).not.toHaveProperty("aide_observer_event");
	});

	it("counts a name the contract does not list as unknown", () => {
		const mapped = mapToolCalls({ aide_future: 4, aide_read: 1 });
		expect(mapped.unknown).toBe(4);
		expect(mapped.aide_read).toBe(1);
		expect(mapped).not.toHaveProperty("aide_future");
	});

	it("has every registered name plus unknown present at zero for an empty tally", () => {
		const mapped = mapToolCalls({});
		expect(Object.keys(mapped).sort()).toEqual([...toolNames, "unknown"].sort());
		expect(Object.values(mapped).every((n) => n === 0)).toBe(true);
	});
});
