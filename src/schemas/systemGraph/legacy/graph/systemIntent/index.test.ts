import { describe, it, expect } from "vitest";
import documentSchema from "../../document/index.js";
import systemIntentSchema from "./index.js";

function makeDocument(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		scope: "The aidemd-suite system.",
		approval: "approved",
		name: "aidemd-suite",
		description: "The products that make AIDE sessions observable from anywhere.",
		intent: "Let a person see and steer AIDE sessions on any machine.",
		...overrides,
	};
}

function makeSystemIntent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		file: ".aide/system.aide",
		document: makeDocument(),
		interactionSequences: [
			"aidemd-mcp writes a session record, then aidemd-supervisor/bridge reads it.",
			"aidemd-supervisor/bridge pushes the change to aidemd-cloud/api.",
		],
		...overrides,
	};
}

describe("systemIntentSchema", () => {
	it("accepts the factory system intent and parses it to itself", () => {
		const result = systemIntentSchema.safeParse(makeSystemIntent());
		expect(result.success).toBe(true);
		expect(result.data).toEqual(makeSystemIntent());
	});

	it("accepts a null document with no sequences", () => {
		const intent = makeSystemIntent({ document: null, interactionSequences: [] });
		const result = systemIntentSchema.safeParse(intent);
		expect(result.success).toBe(true);
		expect(result.data).toEqual(intent);
	});

	it("rejects a document missing name at the document's name", () => {
		const { name: _name, ...document } = makeDocument();
		const result = systemIntentSchema.safeParse(makeSystemIntent({ document }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["document", "name"]);
	});

	it("rejects a document carrying outcomes as an unknown key under document", () => {
		const result = systemIntentSchema.safeParse(makeSystemIntent({ document: makeDocument({ outcomes: {} }) }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
		expect(result.error?.issues[0]?.path).toEqual(["document"]);
	});

	it("rejects a blank sequence at its index", () => {
		const result = systemIntentSchema.safeParse(makeSystemIntent({ interactionSequences: ["a sequence", "   "] }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["interactionSequences", 1]);
	});

	it("rejects a blank first sequence at index 0", () => {
		const result = systemIntentSchema.safeParse(makeSystemIntent({ interactionSequences: [""] }));
		expect(result.error?.issues[0]?.path).toEqual(["interactionSequences", 0]);
	});

	it("rejects a missing document key: null is required, not omission", () => {
		const result = systemIntentSchema.safeParse(makeSystemIntent({ document: undefined }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["document"]);
	});

	it("hands back what documentSchema handed back", () => {
		const parsed = documentSchema.parse(makeDocument());
		const result = systemIntentSchema.parse(makeSystemIntent({ document: parsed }));
		expect(result.document).toEqual(parsed);
	});
});
