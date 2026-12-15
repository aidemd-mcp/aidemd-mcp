import { describe, it, expect } from "vitest";
import takeTurn from "./index.js";

describe("takeTurn", () => {
	it("runs two overlapping works strictly in order", async () => {
		const events: string[] = [];
		let release!: () => void;
		const gate = new Promise<void>((done) => {
			release = done;
		});
		const first = takeTurn(async () => {
			events.push("first start");
			await gate;
			events.push("first end");
			return 1;
		});
		const second = takeTurn(async () => {
			events.push("second start");
			return 2;
		});
		await new Promise((done) => setTimeout(done, 10));
		expect(events).toEqual(["first start"]);
		release();
		expect(await first).toBe(1);
		expect(await second).toBe(2);
		expect(events).toEqual(["first start", "first end", "second start"]);
	});

	it("passes a rejection to its caller without blocking the next work", async () => {
		const failing = takeTurn(async () => {
			throw new Error("boom");
		});
		const next = takeTurn(async () => "ran");
		await expect(failing).rejects.toThrow("boom");
		expect(await next).toBe("ran");
	});
});
