import type allow from "@/service/readAccess/allow/index.js";
import ServiceError from "@/error/index.js";

/**
 * Turns the read-access service's answer into the tool's reply. `isError` is true for every
 * `error` and false for every `data`. An error's text is its entry's end-user text as it
 * stands, except `UNEXPECTED`, which gets a text saying the folder was refused. The error's
 * `context` and `cause` never reach the reply.
 */
export default function formatReply(result: Awaited<ReturnType<typeof allow>>): { text: string; isError: boolean } {
	const { data, error } = result;
	if (error !== undefined) {
		if (error.code === ServiceError.error.UNEXPECTED.code) {
			return {
				text: "Not allowed: unexpected error. Check that the folder can be opened on this computer and try once more; if it fails again, tell the user.",
				isError: true,
			};
		}
		return { text: error.details.en, isError: true };
	}

	if (data.outcome === "already-allowed") {
		return {
			text: `Already allowed: ${data.folder} lies inside ${data.parent}, which is allowed. Nothing was added; aide_discover and aide_read can read it.`,
			isError: false,
		};
	}

	let text = `Allowed: ${data.folder}. aide_discover and aide_read can read it, read-only, until this server process ends.`;
	if (data.replaced) text += " It was already allowed; this replaces its earlier entry.";
	if (data.absorbed.length > 0) text += ` It now also covers these folders allowed before: ${data.absorbed.join(", ")}.`;
	return { text, isError: false };
}
