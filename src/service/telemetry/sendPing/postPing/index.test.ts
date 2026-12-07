import { describe, it, expect, vi } from "vitest";
import { examplePing, maxPingBytes } from "@aidemd-mcp/telemetry-contract";
import type { UsagePayload } from "@/service/telemetry/types/index.js";
import listenerEndpoint from "@/service/telemetry/sendPing/listenerEndpoint/index.js";
import postPing from "./index.js";

const payload: UsagePayload = { ...examplePing };

/** A payload whose JSON body is exactly `bytes` bytes long, padded through the install id. */
const payloadOfSize = (bytes: number): UsagePayload => {
	const bare = Buffer.byteLength(JSON.stringify({ ...payload, installId: "" }), "utf8");
	return { ...payload, installId: "a".repeat(bytes - bare) };
};

const status = (code: number) => async () => new Response(null, { status: code });
const reject = (error: Error) => async () => {
	throw error;
};
const asFetch = (fn: unknown) => fn as typeof globalThis.fetch;
const noWait = async () => undefined;

describe("postPing", () => {
	it("makes one call to the contract's address when the first try answers 201", async () => {
		const fetch = vi.fn(status(201));
		const wait = vi.fn(noWait);

		const result = await postPing({ payload, fetch: asFetch(fetch), wait });

		expect(result).toEqual({ data: { status: 201 } });
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(wait).not.toHaveBeenCalled();
		expect(fetch.mock.calls[0]).toEqual([listenerEndpoint, expect.objectContaining({ body: JSON.stringify(payload) })]);
	});

	it("treats 200 as delivered without a retry", async () => {
		const fetch = vi.fn(status(200));

		const result = await postPing({ payload, fetch: asFetch(fetch), wait: noWait });

		expect(result).toEqual({ data: { status: 200 } });
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("retries once after 1000 ms when the first try answers 503, and succeeds", async () => {
		const order: string[] = [];
		const fetch = vi.fn(async () => {
			order.push("fetch");
			return new Response(null, { status: order.length === 1 ? 503 : 201 });
		});
		const wait = vi.fn(async (ms: number) => {
			order.push(`wait ${ms}`);
		});

		const result = await postPing({ payload, fetch: asFetch(fetch), wait });

		expect(result).toEqual({ data: { status: 201 } });
		expect(order).toEqual(["fetch", "wait 1000", "fetch"]);
	});

	it("retries a 202 once, since only 201 and 200 are delivered", async () => {
		const fetch = vi.fn(status(202));
		const wait = vi.fn(noWait);

		const result = await postPing({ payload, fetch: asFetch(fetch), wait });

		expect(result.error?.code).toBe("REJECTED");
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(wait).toHaveBeenCalledTimes(1);
	});

	it("returns TIMEOUT after exactly two calls when both time out", async () => {
		const fetch = vi.fn(reject(new DOMException("timed out", "TimeoutError")));
		const wait = vi.fn(noWait);

		const result = await postPing({ payload, fetch: asFetch(fetch), wait });

		expect(result.error?.code).toBe("TIMEOUT");
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(wait).toHaveBeenCalledTimes(1);
	});

	it("returns UNREACHABLE after two DNS rejections", async () => {
		const fetch = vi.fn(reject(new TypeError("getaddrinfo ENOTFOUND")));

		const result = await postPing({ payload, fetch: asFetch(fetch), wait: noWait });

		expect(result.error?.code).toBe("UNREACHABLE");
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("returns the last result: REJECTED stays REJECTED after the retry", async () => {
		const fetch = vi.fn(status(500));
		const result = await postPing({ payload, fetch: asFetch(fetch), wait: noWait });
		expect(result.error?.code).toBe("REJECTED");
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("retries a 400 refusal once after 1000 ms and returns the last result's reason", async () => {
		const order: string[] = [];
		const refusal = (reason: string) => JSON.stringify({ status: "refused", reason, message: "words" });
		const fetch = vi.fn(async () => {
			order.push("fetch");
			return new Response(refusal(order.length === 1 ? "bad_value" : "extra_field"), { status: 400 });
		});
		const wait = vi.fn(async (ms: number) => {
			order.push(`wait ${ms}`);
		});

		const result = await postPing({ payload, fetch: asFetch(fetch), wait });

		expect(order).toEqual(["fetch", "wait 1000", "fetch"]);
		expect(result).toEqual({ error: { code: "REJECTED", message: "The listener answered 400.", reason: "extra_field" } });
	});

	it("does not follow a redirect: it asks fetch to error, and the rejection is UNREACHABLE", async () => {
		const fetch = vi.fn(reject(new TypeError("redirect mode is set to error")));

		const result = await postPing({ payload, fetch: asFetch(fetch), wait: noWait });

		const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
		expect(init.redirect).toBe("error");
		expect(result.error?.code).toBe("UNREACHABLE");
	});

	it("sends the JSON content type and user agent and no cookie or authorization header", async () => {
		const fetch = vi.fn(status(201));
		await postPing({ payload, fetch: asFetch(fetch), wait: noWait });

		const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
		const headers = init.headers as Record<string, string>;
		const names = Object.keys(headers).map((key) => key.toLowerCase());
		expect(headers["Content-Type"]).toBe("application/json");
		expect(headers["User-Agent"]).toBe("aidemd-mcp");
		expect(names).not.toContain("cookie");
		expect(names).not.toContain("authorization");
		expect(init.credentials).toBe("omit");
	});

	it("never rejects even when fetch throws synchronously", async () => {
		const fetch = vi.fn(() => {
			throw new Error("sync");
		});

		const result = await postPing({ payload, fetch: asFetch(fetch), wait: noWait });

		expect(result.error?.code).toBe("UNREACHABLE");
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("posts a body of exactly maxPingBytes bytes", async () => {
		const fetch = vi.fn(status(201));
		const exact = payloadOfSize(maxPingBytes);
		expect(Buffer.byteLength(JSON.stringify(exact), "utf8")).toBe(maxPingBytes);

		const result = await postPing({ payload: exact, fetch: asFetch(fetch), wait: noWait });

		expect(result).toEqual({ data: { status: 201 } });
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("makes no call and no retry, and answers TOO_LARGE, for a body of maxPingBytes + 1 bytes", async () => {
		const fetch = vi.fn(status(201));
		const wait = vi.fn(noWait);
		const over = payloadOfSize(maxPingBytes + 1);
		expect(Buffer.byteLength(JSON.stringify(over), "utf8")).toBe(maxPingBytes + 1);

		const result = await postPing({ payload: over, fetch: asFetch(fetch), wait });

		expect(result.error?.code).toBe("TOO_LARGE");
		expect(result.data).toBeUndefined();
		expect(fetch).not.toHaveBeenCalled();
		expect(wait).not.toHaveBeenCalled();
	});

	it("counts bytes, not characters: a multi-byte body over the limit is refused", async () => {
		const fetch = vi.fn(status(201));
		const wide: UsagePayload = { ...payload, installId: "é".repeat(Math.ceil(maxPingBytes / 2)) };

		const result = await postPing({ payload: wide, fetch: asFetch(fetch), wait: noWait });

		expect(result.error?.code).toBe("TOO_LARGE");
		expect(fetch).not.toHaveBeenCalled();
	});
});
