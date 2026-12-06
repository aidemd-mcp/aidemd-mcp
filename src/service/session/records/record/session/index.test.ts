import { describe, it, expect, vi, beforeEach } from "vitest";

type GetSession = typeof import("@/service/session/records/record/session/index.js").default;

let getSession: GetSession;

beforeEach(async () => {
	vi.resetModules();
	getSession = (await import("@/service/session/records/record/session/index.js")).default;
});

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe("getSession", () => {
	it("returns the same object on every call", () => {
		expect(getSession()).toBe(getSession());
	});

	it("sets the sessionId once and the pid from the process", () => {
		const first = getSession().sessionId;
		expect(getSession().sessionId).toBe(first);
		expect(getSession().pid).toBe(process.pid);
		expect(getSession().beganRecorded).toBe(false);
		expect(getSession().claudeSessionId).toBeNull();
	});

	it("hands out a strictly increasing, clock-ordered seq", () => {
		const session = getSession();
		const before = Date.now() * 1000;
		const [one, two, three] = [session.nextSeq(), session.nextSeq(), session.nextSeq()];
		expect(one).toBeGreaterThanOrEqual(before);
		expect(two).toBeGreaterThan(one);
		expect(three).toBeGreaterThan(two);
	});

	it("runs enqueued writes in enqueue order whatever their delays", async () => {
		const session = getSession();
		const order: number[] = [];
		const write = (n: number, delay: number) => async () => {
			await sleep(delay);
			order.push(n);
			return n;
		};

		const results = await Promise.all([
			session.enqueue(write(1, 60)),
			session.enqueue(write(2, 30)),
			session.enqueue(write(3, 0)),
		]);

		expect(order).toEqual([1, 2, 3]);
		expect(results).toEqual([1, 2, 3]);
	});

	it("keeps the chain alive after a rejected write", async () => {
		const session = getSession();
		const failing = session.enqueue(async () => {
			throw new Error("boom");
		});
		const following = session.enqueue(async () => "ran");

		await expect(failing).rejects.toThrow("boom");
		await expect(following).resolves.toBe("ran");
	});

	it("creates a new sessionId after the module is reset", async () => {
		const first = getSession().sessionId;
		vi.resetModules();
		const fresh = (await import("@/service/session/records/record/session/index.js")).default;
		expect(fresh().sessionId).not.toBe(first);
	});
});
