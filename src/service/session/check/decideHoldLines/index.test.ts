import { describe, it, expect } from "vitest";
import decideHoldLines from "./index.js";

const B = { sessionId: "b" };
const C = { sessionId: "c" };

describe("decideHoldLines", () => {
	it("halt with no open hold writes halted", () => {
		expect(decideHoldLines({ lastHold: { open: false }, holders: [B] })).toEqual([
			{ kind: "halted", holders: [B] },
		]);
	});

	it("halt with an open hold on the same refs writes nothing", () => {
		expect(decideHoldLines({ lastHold: { open: true, holders: [B] }, holders: [B] })).toEqual([]);
	});

	it("halt with an open hold on different refs clears the old holders then halts on the new", () => {
		expect(decideHoldLines({ lastHold: { open: true, holders: [B] }, holders: [C] })).toEqual([
			{ kind: "halt_cleared", holders: [B] },
			{ kind: "halted", holders: [C] },
		]);
	});

	it("clean with an open hold clears the old holders", () => {
		expect(decideHoldLines({ lastHold: { open: true, holders: [B] }, holders: [] })).toEqual([
			{ kind: "halt_cleared", holders: [B] },
		]);
	});

	it("clean with no open hold writes nothing", () => {
		expect(decideHoldLines({ lastHold: { open: false }, holders: [] })).toEqual([]);
	});
});
