import { describe, it, expect, vi } from "vitest";
import attemptPost from "./index.js";

const call = (fetch: typeof globalThis.fetch) =>
	attemptPost({ endpoint: "https://listener.test/ping", body: '{"a":1}', fetch });

const answering = (status: number) => vi.fn(async () => new Response(null, { status })) as unknown as typeof globalThis.fetch;
const answeringWith = (status: number, text: string) =>
	vi.fn(async () => new Response(text, { status })) as unknown as typeof globalThis.fetch;
const rejecting = (error: unknown) =>
	vi.fn(async () => {
		throw error;
	}) as unknown as typeof globalThis.fetch;

describe("attemptPost", () => {
	it.each([201, 200])("is delivered for %i", async (status) => {
		expect(await call(answering(status))).toEqual({ data: { status } });
	});

	it.each([202, 204, 299, 302, 400, 404, 503])("returns REJECTED for %i", async (status) => {
		const result = await call(answering(status));
		expect(result.error?.code).toBe("REJECTED");
		expect(result.data).toBeUndefined();
	});

	it("keeps a 400 refusal's reason and never its message", async () => {
		const refusal = { status: "refused", reason: "bad_value", message: "listener words that must not be kept" };
		const result = await call(answeringWith(400, JSON.stringify(refusal)));

		expect(result).toEqual({ error: { code: "REJECTED", message: "The listener answered 400.", reason: "bad_value" } });
		expect(JSON.stringify(result)).not.toContain("listener words");
	});

	it.each([
		["a body that is not JSON", "<html>bad gateway</html>"],
		["an unknown reason", JSON.stringify({ status: "refused", reason: "because", message: "x" })],
		["JSON of another shape", JSON.stringify({ status: "failed" })],
		["an empty body", ""],
	])("returns REJECTED without a reason for a 400 with %s", async (_label, text) => {
		const result = await call(answeringWith(400, text));

		expect(result).toEqual({ error: { code: "REJECTED", message: "The listener answered 400." } });
		expect(result.error).not.toHaveProperty("reason");
	});

	it("returns REJECTED without a reason when a 400 body cannot be read", async () => {
		const fetch = vi.fn(async () => ({
			status: 400,
			text: async () => {
				throw new Error("stream failed");
			},
			body: { cancel: async () => undefined },
		})) as unknown as typeof globalThis.fetch;

		expect(await call(fetch)).toEqual({ error: { code: "REJECTED", message: "The listener answered 400." } });
	});

	it("returns TIMEOUT when the signal times out", async () => {
		const result = await call(rejecting(new DOMException("timed out", "TimeoutError")));
		expect(result.error?.code).toBe("TIMEOUT");
	});

	it("returns TIMEOUT on an abort", async () => {
		const result = await call(rejecting(new DOMException("aborted", "AbortError")));
		expect(result.error?.code).toBe("TIMEOUT");
	});

	it.each(["ENOTFOUND", "ECONNREFUSED", "redirect mode is set to error", "TLS failure"])(
		"returns UNREACHABLE for a %s rejection",
		async (message) => {
			const result = await call(rejecting(new TypeError(message)));
			expect(result.error?.code).toBe("UNREACHABLE");
		},
	);

	it("returns UNREACHABLE for a rejection that is not an Error", async () => {
		expect((await call(rejecting("boom"))).error?.code).toBe("UNREACHABLE");
	});

	it("does not throw when fetch throws synchronously", async () => {
		const fetch = vi.fn(() => {
			throw new Error("sync");
		}) as unknown as typeof globalThis.fetch;
		expect((await call(fetch)).error?.code).toBe("UNREACHABLE");
	});

	it("sends the JSON content type and user agent, no credentials, no redirect following and a signal", async () => {
		const fetch = vi.fn(async () => new Response(null, { status: 200 }));
		await call(fetch as unknown as typeof globalThis.fetch);
		const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe("https://listener.test/ping");
		expect(init.method).toBe("POST");
		expect(init.body).toBe('{"a":1}');
		expect(init.headers).toEqual({ "Content-Type": "application/json", "User-Agent": "aidemd-mcp" });
		expect(init.credentials).toBe("omit");
		expect(init.redirect).toBe("error");
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});

	it("limits the attempt with AbortSignal.timeout(4000)", async () => {
		const timeout = vi.spyOn(AbortSignal, "timeout");
		await call(answering(200));
		expect(timeout).toHaveBeenCalledWith(4000);
		timeout.mockRestore();
	});

	it.each([200, 201, 202, 503])("cancels the response body for %i", async (status) => {
		const cancel = vi.fn(async () => undefined);
		const fetch = vi.fn(async () => ({ status, body: { cancel } })) as unknown as typeof globalThis.fetch;
		await call(fetch);
		expect(cancel).toHaveBeenCalledOnce();
	});
});
