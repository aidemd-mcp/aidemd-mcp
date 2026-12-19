import { describe, it, expect } from "vitest";
import { parse } from "yaml";
import { APPROVAL_FIELD } from "@/util/governedValue/fields/index.js";
import documentSchema from "./index.js";

function makeDocument(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		scope: ".",
		approval: "proposed",
		name: "aidemd-suite",
		description: "The aidemd system: AIDE runs sessions on a developer's machines.",
		intent: "A developer runs AIDE sessions on their machines and sees and manages all of them in one dashboard.",
		...overrides,
	};
}

const SUITE_FRONTMATTER = `
scope: .
approval: proposed
name: aidemd-suite
description: "The aidemd system: AIDE runs sessions on a developer's machines, and the supervisor and AIDEMD Cloud let the developer see and manage every one of them in one place."
intent: >
  A developer runs AIDE sessions on their machines and sees and manages all
  of them in one dashboard: on the same computer, on a server they run, or
  through AIDEMD Cloud. Used from outside by developers running AIDE and by
  developers watching their machines from a browser, desk or phone. The
  system monitors and manages sessions; it never controls, steers or talks to
  agents, never keeps session history anywhere but the machine, never opens a
  machine to inbound connections, and never runs sessions or hosts brains in
  the cloud.
`;

describe("documentSchema", () => {
	it("accepts the factory document", () => {
		expect(documentSchema.safeParse(makeDocument()).success).toBe(true);
	});

	it.each(["scope", "approval", "name", "description", "intent"])("rejects a missing %s and names it in the issue path", (key) => {
		const document = makeDocument();
		delete document[key];
		const result = documentSchema.safeParse(document);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual([key]);
	});

	it.each(["outcomes", "version", "alignment", "components", "references"])("rejects %s as an unknown key", (key) => {
		const result = documentSchema.safeParse(makeDocument({ [key]: "x" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
	});

	it("rejects an approval outside the list", () => {
		const result = documentSchema.safeParse(makeDocument({ approval: "draft" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["approval"]);
	});

	it("rejects a name that is not a plain name", () => {
		const result = documentSchema.safeParse(makeDocument({ name: "AIDEMD Suite" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["name"]);
	});

	it("accepts the frontmatter of the aidemd-suite system.aide with the name added", () => {
		const result = documentSchema.safeParse(parse(SUITE_FRONTMATTER));
		expect(result.error?.issues).toBeUndefined();
		expect(result.success).toBe(true);
	});

	it("lists the same approval values as APPROVAL_FIELD", () => {
		expect(documentSchema.shape.approval.options).toEqual([...APPROVAL_FIELD.values]);
	});
});
