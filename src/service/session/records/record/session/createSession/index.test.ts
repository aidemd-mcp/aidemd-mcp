import { describe, it, expect, vi, afterEach } from "vitest";
import createSession from "@/service/session/records/record/session/createSession/index.js";

const LOG = "c1f0a2b3-1111-4222-8333-444455556666";

afterEach(() => {
	vi.useRealTimers();
});

describe("createSession", () => {
	it("starts with the given log id and Claude id, this process's pid and no began record", () => {
		const session = createSession({ logId: LOG, claudeSessionId: "claude-1" });
		expect(session.sessionId).toBe(LOG);
		expect(session.claudeSessionId).toBe("claude-1");
		expect(session.pid).toBe(process.pid);
		expect(session.beganRecorded).toBe(false);
	});

	it("keeps a null Claude id for a conversation-less host", () => {
		expect(createSession({ logId: LOG, claudeSessionId: null }).claudeSessionId).toBeNull();
	});

	it("stamps seq from the clock, at the start of the millisecond", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-06T10:00:00.000Z"));
		const session = createSession({ logId: LOG, claudeSessionId: null });
		expect(session.nextSeq()).toBe(Date.now() * 1000);
	});

	it("hands out a strictly increasing seq across 10 000 calls inside one millisecond", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-06T10:00:00.000Z"));
		const session = createSession({ logId: LOG, claudeSessionId: null });
		let previous = session.nextSeq();
		for (let i = 0; i < 10_000; i += 1) {
			const next = session.nextSeq();
			expect(next).toBeGreaterThan(previous);
			expect(Number.isSafeInteger(next)).toBe(true);
			previous = next;
		}
	});

	it("never goes back when the clock does", () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-06T10:00:10.000Z"));
		const session = createSession({ logId: LOG, claudeSessionId: null });
		const first = session.nextSeq();
		vi.setSystemTime(new Date("2026-12-06T10:00:00.000Z"));
		expect(session.nextSeq()).toBe(first + 1);
	});

	it("runs queued writes in order", async () => {
		const session = createSession({ logId: LOG, claudeSessionId: null });
		const order: number[] = [];
		await Promise.all([
			session.enqueue(async () => {
				await new Promise((resolve) => setTimeout(resolve, 10));
				order.push(1);
			}),
			session.enqueue(async () => {
				order.push(2);
			}),
		]);
		expect(order).toEqual([1, 2]);
	});

	it("keeps the chain going after a rejected write", async () => {
		const session = createSession({ logId: LOG, claudeSessionId: null });
		const failed = session.enqueue(async () => {
			throw new Error("boom");
		});
		await expect(failed).rejects.toThrow("boom");
		await expect(session.enqueue(async () => "next")).resolves.toBe("next");
	});
});
