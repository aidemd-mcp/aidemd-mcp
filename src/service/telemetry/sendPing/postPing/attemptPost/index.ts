import { refused } from "@aidemd-mcp/telemetry-contract";
import type { RefusalReason } from "@aidemd-mcp/telemetry-contract";
import type { PingResult } from "@/service/telemetry/types/index.js";

const ATTEMPT_LIMIT_MS = 4000;

/**
 * Reads a 400 answer's body and returns its refusal reason, or `undefined` when
 * the body cannot be read, is not JSON or is not the contract's `refused` shape.
 * The listener's own `message` is never read out of the parsed body.
 */
async function readRefusalReason(response: Response): Promise<RefusalReason | undefined> {
	try {
		const parsed = refused.safeParse(JSON.parse(await response.text()));
		return parsed.success ? parsed.data.reason : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Makes one POST of `body` to `endpoint` within 4000 ms: JSON content type,
 * `User-Agent: aidemd-mcp`, no credentials, and a redirect is an error rather
 * than followed, so the payload cannot reach a host the endpoint constant does
 * not name. Only the answers the telemetry contract calls delivered count as
 * data: 201 (stored) and 200 (already stored). The response body is cancelled
 * so the socket is freed, except a 400's, which is read for its refusal reason.
 *
 * Never throws. Error codes:
 * - `REJECTED`: the listener answered with anything but 201 or 200 (another 2xx included).
 *   A 400 carries `reason` when its body is the contract's refusal; the listener's `message` is never kept.
 * - `TIMEOUT`: the request ran past its limit or was aborted.
 * - `UNREACHABLE`: any other failure to complete the request (DNS, refused connection, redirect, TLS).
 */
export default async function attemptPost({
	endpoint,
	body,
	fetch,
}: {
	endpoint: string;
	body: string;
	fetch: typeof globalThis.fetch;
}): Promise<PingResult> {
	try {
		const response = await fetch(endpoint, {
			method: "POST",
			headers: { "Content-Type": "application/json", "User-Agent": "aidemd-mcp" },
			body,
			credentials: "omit",
			redirect: "error",
			signal: AbortSignal.timeout(ATTEMPT_LIMIT_MS),
		});
		if (response.status === 400) {
			const reason = await readRefusalReason(response);
			await response.body?.cancel().catch(() => undefined);
			const message = "The listener answered 400.";
			return { error: reason === undefined ? { code: "REJECTED", message } : { code: "REJECTED", message, reason } };
		}
		await response.body?.cancel().catch(() => undefined);
		if (response.status === 201 || response.status === 200) return { data: { status: response.status } };
		return { error: { code: "REJECTED", message: `The listener answered ${response.status}.` } };
	} catch (cause) {
		const name = cause instanceof Error ? cause.name : "";
		if (name === "TimeoutError" || name === "AbortError") {
			return { error: { code: "TIMEOUT", message: `The listener did not answer within ${ATTEMPT_LIMIT_MS} ms.` } };
		}
		return { error: { code: "UNREACHABLE", message: "The listener could not be reached." } };
	}
}
