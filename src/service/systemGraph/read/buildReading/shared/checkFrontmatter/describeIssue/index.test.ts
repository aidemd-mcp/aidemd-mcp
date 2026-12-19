import { describe, expect, it } from "vitest";
import { component, system } from "@/schemas/systemGraph/index.js";
import describeIssue from "./index.js";

const page = {
	name: "Api",
	type: "project",
	source: "git@github.com:owner/repo.git",
	description: "The thing.",
	consumes: [],
	provides: [{ key: "api", type: "surface", kind: ["http"], description: "An API.", auth: ["none"] }],
};

const document = {
	scope: "system",
	approval: "approved",
	key: "aidemd-suite",
	name: "AIDE suite",
	description: "The suite.",
	intent: "Document it.",
};

/** The one message `describeIssue` gives for the first zod issue a component file raises. */
function describeComponent(frontmatter: unknown): string {
	const issue = component.safeParse(frontmatter).error?.issues[0];
	if (issue === undefined) throw new Error("expected an issue");
	return describeIssue({ issue, frontmatter });
}

describe("describeIssue", () => {
	it("says a field is missing when the frontmatter holds no value there", () => {
		const { name: _name, ...withoutName } = page;

		expect(describeComponent(withoutName)).toBe("`name` is missing.");
	});

	it("says a missing type is missing, though zod says only that the discriminator is invalid", () => {
		const { type: _type, ...withoutType } = page;

		expect(describeComponent(withoutType)).toBe("`type` is missing.");
	});

	it("says a field set to undefined is missing", () => {
		expect(describeComponent({ ...page, type: undefined })).toBe("`type` is missing.");
	});

	it("says a nested field is missing with its dotted path", () => {
		const { kind: _kind, ...withoutKind } = page.provides[0];

		expect(describeComponent({ ...page, provides: [withoutKind] })).toBe("`provides.0.kind` is missing.");
	});

	it("says a field is missing in a system file too", () => {
		const { key: _key, ...withoutKey } = document;
		const issue = system.safeParse(withoutKey).error?.issues[0];
		if (issue === undefined) throw new Error("expected an issue");

		expect(describeIssue({ issue, frontmatter: withoutKey })).toBe("`key` is missing.");
	});

	it("gives a wrong type as the field, then the discriminator's own message", () => {
		const bad = { ...page, type: "service" };

		expect(describeComponent(bad)).toBe("`type`: Invalid discriminator value. Expected 'project' | 'subcomponent' | 'queue'");
	});

	it("gives an unknown key as not a field of the format, at the issue's path", () => {
		const frontmatter = { ...page, provides: [{ ...page.provides[0], colour: "red" }] };
		const issue = component.safeParse(frontmatter).error?.issues[0];
		if (issue?.code !== "unrecognized_keys") throw new Error("expected an unknown-keys issue");

		const message = describeIssue({ issue: { ...issue, path: [...issue.path, "colour"], keys: ["colour"] }, frontmatter });

		expect(message).toBe("`provides.0.colour` is not a field of the format.");
	});

	it("gives a union every branch refused as the first message of each branch, joined with or", () => {
		const bad = { ...page, provides: [{ ...page.provides[0], auth: [{ method: "zzz" }] }] };
		const issue = component.safeParse(bad).error?.issues[0];
		if (issue?.code !== "invalid_union") throw new Error("expected a union issue");
		const [first, second] = issue.errors.map((branch) => branch[0].message);

		expect(describeComponent(bad)).toBe(`\`provides.0.auth\`: ${first} or ${second}`);
		expect(first).not.toBe(second);
	});

	it("gives each branch message once when the branches agree", () => {
		const bad = { ...page, provides: [{ ...page.provides[0], auth: "x" }] };

		expect(describeComponent(bad)).toBe("`provides.0.auth`: Invalid input: expected array, received string");
	});

	it("gives anything else as the field, then the issue's own message", () => {
		const bad = { ...page, source: "my-package" };
		const issue = component.safeParse(bad).error?.issues[0];

		expect(describeComponent(bad)).toBe(`\`source\`: ${issue?.message}`);
	});

	it("does not say missing for a field that holds a value of the wrong type", () => {
		expect(describeComponent({ ...page, name: 7 })).toBe("`name`: Invalid input: expected string, received number");
	});
});
