import { describe, expect, it } from "vitest";
import ServiceError from "@/error/index.js";
import formatReply from "./index.js";

describe("formatReply: allowed", () => {
	it("answers a plain allow", () => {
		expect(formatReply({ data: { outcome: "allowed", folder: "/x/brain", replaced: false, absorbed: [] } })).toEqual({
			text: "Allowed: /x/brain. aide_discover and aide_read can read it, read-only, until this server process ends.",
			isError: false,
		});
	});

	it("adds the replaced sentence", () => {
		expect(formatReply({ data: { outcome: "allowed", folder: "/x/brain", replaced: true, absorbed: [] } })).toEqual({
			text: "Allowed: /x/brain. aide_discover and aide_read can read it, read-only, until this server process ends. It was already allowed; this replaces its earlier entry.",
			isError: false,
		});
	});

	it("names the folders it absorbed", () => {
		expect(formatReply({ data: { outcome: "allowed", folder: "/x/brain", replaced: false, absorbed: ["/x/brain/a", "/x/brain/b"] } })).toEqual({
			text: "Allowed: /x/brain. aide_discover and aide_read can read it, read-only, until this server process ends. It now also covers these folders allowed before: /x/brain/a, /x/brain/b.",
			isError: false,
		});
	});
});

describe("formatReply: already allowed", () => {
	it("names the folder and its allowed parent", () => {
		expect(formatReply({ data: { outcome: "already-allowed", folder: "/x/brain/notes", parent: "/x/brain" } })).toEqual({
			text: "Already allowed: /x/brain/notes lies inside /x/brain, which is allowed. Nothing was added; aide_discover and aide_read can read it.",
			isError: false,
		});
	});
});

describe("formatReply: errors", () => {
	it("gives UNEXPECTED its own text and never shows the cause", () => {
		const error = new ServiceError(ServiceError.error.UNEXPECTED, { cause: new Error("secret disk detail") });
		const reply = formatReply({ error });
		expect(reply).toEqual({
			text: "Not allowed: unexpected error. Check that the folder can be opened on this computer and try once more; if it fails again, tell the user.",
			isError: true,
		});
		expect(reply.text).not.toContain("secret disk detail");
	});

	it.each(Object.entries(ServiceError.error.readAccess))("answers %s with its own text, as an error", (_code, entry) => {
		const reply = formatReply({ error: new ServiceError(entry, { context: { path: "/secret/context" } }) });
		expect(reply.text).toBe(entry.details.en);
		expect(reply.text.startsWith("Not allowed:")).toBe(true);
		expect(reply.text).not.toContain("/secret/context");
		expect(reply.isError).toBe(true);
	});
});
