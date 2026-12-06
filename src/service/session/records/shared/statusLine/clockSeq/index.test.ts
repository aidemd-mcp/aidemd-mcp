import { describe, expect, it } from "vitest";
import clockSeq from "@/service/session/records/shared/statusLine/clockSeq/index.js";

const NOW = Date.parse("2026-12-06T10:00:00.000Z");

describe("clockSeq", () => {
	it("with a floor, starts at the millisecond when the floor is behind it", () => {
		expect(clockSeq({ now: NOW, floor: 0 })).toBe(NOW * 1000);
		expect(clockSeq({ now: NOW, floor: NOW * 1000 - 5 })).toBe(NOW * 1000);
	});

	it("with a floor, goes one past the floor when the clock has not moved on", () => {
		expect(clockSeq({ now: NOW, floor: NOW * 1000 })).toBe(NOW * 1000 + 1);
		expect(clockSeq({ now: NOW - 10, floor: NOW * 1000 + 40 })).toBe(NOW * 1000 + 41);
	});

	it("is strictly increasing over 10 000 calls inside one millisecond", () => {
		let last = 0;
		for (let call = 0; call < 10_000; call += 1) {
			const next = clockSeq({ now: NOW, floor: last });
			expect(next).toBeGreaterThan(last);
			last = next;
		}
		expect(Number.isSafeInteger(last)).toBe(true);
	});

	it("is strictly increasing when the clock steps backwards", () => {
		const first = clockSeq({ now: NOW, floor: 0 });
		const second = clockSeq({ now: NOW - 60_000, floor: first });
		expect(second).toBe(first + 1);
	});

	it("without a floor, lands in the upper band of its millisecond", () => {
		for (let call = 0; call < 2_000; call += 1) {
			const seq = clockSeq({ now: NOW });
			expect(seq).toBeGreaterThanOrEqual(NOW * 1000 + 500);
			expect(seq).toBeLessThanOrEqual(NOW * 1000 + 999);
		}
	});

	it("without a floor, varies with the random offset", () => {
		const seen = new Set<number>();
		for (let call = 0; call < 500; call += 1) seen.add(clockSeq({ now: NOW }));
		expect(seen.size).toBeGreaterThan(1);
	});

	it("always returns a safe integer", () => {
		for (const now of [1, NOW, Date.parse("2100-01-01T00:00:00.000Z")]) {
			expect(Number.isSafeInteger(clockSeq({ now }))).toBe(true);
			expect(Number.isSafeInteger(clockSeq({ now, floor: 0 }))).toBe(true);
		}
	});
});
