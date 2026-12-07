import { maxPingBytes } from "@aidemd-mcp/telemetry-contract";
import listenerEndpoint from "@/service/telemetry/sendPing/listenerEndpoint/index.js";
import attemptPost from "@/service/telemetry/sendPing/postPing/attemptPost/index.js";
import type { PingResult, UsagePayload } from "@/service/telemetry/types/index.js";

const RETRY_PAUSE_MS = 1000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Posts one day's payload to the listener the telemetry contract names: one try,
 * then, on any failure, one retry after 1000 ms, and the last result is returned.
 * A body over the contract's `maxPingBytes` is not posted at all and not retried,
 * since the listener would refuse it again. Nothing is queued or written; a failed
 * day is dropped by the caller. `fetch` and `wait` are injectable for tests.
 *
 * Never throws. Error codes (from the last attempt, or `TOO_LARGE` before any):
 * - `TOO_LARGE`: the serialized ping is over `maxPingBytes`, so no request was made.
 * - `TIMEOUT`: the attempt ran past its 4000 ms limit.
 * - `UNREACHABLE`: the request could not be completed.
 * - `REJECTED`: the listener answered anything but 201 or 200; a 400 refusal carries its `reason`.
 */
export default async function postPing({
	payload,
	fetch = globalThis.fetch,
	wait = sleep,
}: {
	payload: UsagePayload;
	fetch?: typeof globalThis.fetch;
	wait?: (ms: number) => Promise<void>;
}): Promise<PingResult> {
	const body = JSON.stringify(payload);
	const size = Buffer.byteLength(body, "utf8");
	if (size > maxPingBytes) {
		return { error: { code: "TOO_LARGE", message: `The ping is ${size} bytes, over the ${maxPingBytes} byte limit.` } };
	}
	const first = await attemptPost({ endpoint: listenerEndpoint, body, fetch });
	if (first.error === undefined) return first;
	await wait(RETRY_PAUSE_MS);
	return attemptPost({ endpoint: listenerEndpoint, body, fetch });
}
