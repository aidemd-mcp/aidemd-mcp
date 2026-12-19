import { describe, expect, it } from "vitest";
import findCommonProblems from "./index.js";

const surface = { key: "api", type: "surface", kind: ["http"], description: "An API.", auth: ["none"] };
const channel = { key: "work", type: "channel", kind: ["poll"], description: "A channel.", auth: ["none"], schema: "https://example.com/schema.json" };

/** A complete project frontmatter with no `type`, as a file that forgot it would read. */
const typeless = {
	name: "Api",
	source: "git@github.com:owner/repo.git",
	description: "The thing.",
	consumes: [],
	provides: [surface],
};

function fieldsOf(raw: Record<string, unknown>): string[] {
	return findCommonProblems({ raw }).map((problem) => (problem.rule === "invalid-field" ? problem.path.join(".") : problem.rule));
}

describe("findCommonProblems", () => {
	it("finds nothing in a file whose only fault is a missing type", () => {
		expect(findCommonProblems({ raw: typeless })).toEqual([]);
	});

	it("finds a missing name and a bad source, in the order the first check gives them", () => {
		const { name: _name, ...withoutName } = typeless;

		expect(fieldsOf({ ...withoutName, source: "nowhere" })).toEqual(["name", "source"]);
	});

	it("keeps the path, the unknown mark and the message of each problem", () => {
		const { name: _name, ...withoutName } = typeless;

		expect(findCommonProblems({ raw: withoutName })).toEqual([{ rule: "invalid-field", path: ["name"], unknown: false, message: "`name` is missing." }]);
	});

	it("finds an unknown field no type has", () => {
		const problems = findCommonProblems({ raw: { ...typeless, colour: "red" } });

		expect(problems).toEqual([{ rule: "invalid-field", path: ["colour"], unknown: true, message: "`colour` is not a field of the format." }]);
	});

	it("leaves out consumes, which a queue refuses but a project allows", () => {
		expect(fieldsOf({ ...typeless, consumes: ["app#provides/api"] })).toEqual([]);
	});

	it("leaves out a poll channel, which a queue allows but a project refuses", () => {
		expect(fieldsOf({ ...typeless, provides: [channel] })).toEqual([]);
	});

	it("leaves out a missing consumes, which a project and a subcomponent need but a queue refuses", () => {
		const { consumes: _consumes, ...withoutConsumes } = typeless;

		expect(fieldsOf(withoutConsumes)).toEqual([]);
	});

	it("does not change the mapping it is given", () => {
		const raw = { ...typeless, colour: "red" };
		const before = JSON.stringify(raw);

		findCommonProblems({ raw });

		expect(JSON.stringify(raw)).toBe(before);
	});
});
