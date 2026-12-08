import sendJson from "../../shared/sendJson/index.js";
import { schema, stopHeader, stopValue } from "../../shared/shutdownRequest/index.js";
import type { RouteInput } from "../../types/index.js";
import readJsonBody from "../postEvent/readJsonBody/index.js";

const BODY_LIMIT = 4_096;

/**
 * POST /api/shutdown — the `observer stop` command asks this observer to stop. No start ever sends it.
 * guardRequest has already proved Host, the token header (the query token is never accepted on a
 * POST) and, when present, a local Origin. This route then refuses any `Origin` header outright: a
 * page always sends one, the user's own tools (Node `fetch`) send none, so a page can never trigger
 * it. The body must be JSON `{ version }`. The observer stops only when the request carries the stop
 * header (`x-aide-observer-stop: 1`), whatever the caller's version, else 409 and it keeps serving.
 * On acceptance it answers 202 and calls `ctx.shutdown()` once the response
 * has finished, so the caller always receives its answer. Never a page control.
 */
export default async function postShutdown({ req, res, ctx }: RouteInput): Promise<void> {
	if (req.headers.origin !== undefined) {
		sendJson({ res, status: 403, body: { error: { message: "The shutdown request is for local tools only." } } });
		return;
	}

	const mediaType = (req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
	if (mediaType !== "application/json") {
		sendJson({ res, status: 415, body: { error: { message: "Content-Type must be application/json." } } });
		return;
	}

	const body = await readJsonBody({ req, limit: BODY_LIMIT });
	if (body.kind === "too-large") {
		sendJson({ res, status: 413, body: { error: { message: "Request body is too large.", details: `Limit is ${BODY_LIMIT} bytes.` } } });
		return;
	}
	if (body.kind === "malformed") {
		sendJson({ res, status: 400, body: { error: { message: "Request body is not valid JSON.", details: body.reason } } });
		return;
	}

	const parsed = schema.safeParse(body.value);
	if (!parsed.success) {
		sendJson({ res, status: 400, body: { error: { message: "Invalid shutdown request.", details: parsed.error.message } } });
		return;
	}

	if (req.headers[stopHeader] !== stopValue) {
		sendJson({
			res,
			status: 409,
			body: { error: { message: "Only a stop request is accepted; a start never stops a running observer." } },
		});
		return;
	}

	// Connection: close lets the caller's socket end once the 202 is written; the stop that follows
	// closes every remaining connection.
	res.once("finish", () => ctx.shutdown());
	sendJson({
		res,
		status: 202,
		body: { data: { stopping: true, version: ctx.version } },
		headers: { Connection: "close" },
	});
}
