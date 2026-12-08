import pageAssets from "@/observer/shared/pageAssets/index.js";
import protocol from "@/service/session/records/shared/protocol/index.js";
import type { PortState } from "../../types/index.js";

/** How long one probe waits for an answer before calling the port taken by something else. */
export const PROBE_TIMEOUT_MS = 1_000;

/**
 * What holds `port` on 127.0.0.1, told apart without changing anything: `GET /` with the JSON
 * Accept and, when a token is known, the token header. Connection refused is `free`. A 200 whose
 * body carries the observer's index marker is `observer` with its version and process id (null
 * when it sends none). A 401 means something that wants a token we do not hold: a second, tokenless
 * `GET /` for the page shell; the observer's own shell (it references its own script) is `observer`
 * with no version or pid (another user's observer), anything else is `other`. Any other answer, a
 * timeout or another socket error is `other`: something holds the port. Sends only GETs, never
 * posts, never throws.
 */
export default async function probePort({ port, token }: { port: number; token: string | null }): Promise<PortState> {
	const url = `http://${protocol.bindHost}:${port}/`;
	try {
		const response = await fetch(url, {
			headers: { accept: "application/json", ...(token === null ? {} : { [protocol.tokenHeader]: token }) },
			signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
		});

		if (response.status === 200) return await readIndex({ response });
		if (response.status === 401) return await readShell({ url });
		return { kind: "other" };
	} catch (error: unknown) {
		return isRefused({ error }) ? { kind: "free" } : { kind: "other" };
	}
}

/** Reads a 200 answer as the observer's index JSON, or `other` when it is not. */
async function readIndex({ response }: { response: Response }): Promise<PortState> {
	const body = (await response.json().catch(() => null)) as { data?: { observer?: unknown; version?: unknown; pid?: unknown } } | null;
	if (body?.data?.observer !== protocol.indexMarker) return { kind: "other" };

	const { version, pid } = body.data;
	return {
		kind: "observer",
		version: typeof version === "string" && version !== "" ? version : null,
		pid: typeof pid === "number" && Number.isInteger(pid) && pid > 0 ? pid : null,
	};
}

/** Asks for the page shell without a token: the observer's own shell names its own script. */
async function readShell({ url }: { url: string }): Promise<PortState> {
	try {
		const response = await fetch(url, { headers: { accept: "text/html" }, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
		if (response.status !== 200) return { kind: "other" };
		const html = await response.text();
		return html.includes(`${pageAssets.urlFolder}${pageAssets.script}`)
			? { kind: "observer", version: null, pid: null }
			: { kind: "other" };
	} catch {
		return { kind: "other" };
	}
}

/** True when a failed fetch was a refused connection: nothing listens on the port. */
function isRefused({ error }: { error: unknown }): boolean {
	const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
	return cause?.code === "ECONNREFUSED";
}
