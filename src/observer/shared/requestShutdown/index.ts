import protocol from "@/service/session/records/shared/protocol/index.js";
import type { RunningObserver } from "../../types/index.js";
import { stopHeader, stopValue } from "../shutdownRequest/index.js";

const REQUEST_TIMEOUT_MS = 1_000;

/**
 * The `observer stop` command's request: POST the shutdown route with the observer's token, the
 * stop header and the caller's version. A start never sends it. 202 means the observer will stop,
 * 409 means it refused, anything else, a timeout or a throw is a failure. Never throws.
 */
export default async function requestShutdown({
	observer,
	version,
}: {
	observer: RunningObserver;
	version: string;
}): Promise<"accepted" | "refused" | "failed"> {
	try {
		const response = await fetch(`${observer.address}${protocol.shutdownRoute}`, {
			method: "POST",
			headers: {
				[protocol.tokenHeader]: observer.token,
				[stopHeader]: stopValue,
				"content-type": "application/json",
			},
			body: JSON.stringify({ version }),
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		});
		if (response.status === 202) return "accepted";
		if (response.status === 409) return "refused";
		return "failed";
	} catch {
		return "failed";
	}
}
