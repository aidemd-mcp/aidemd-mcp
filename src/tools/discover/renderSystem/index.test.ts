import { describe, expect, it } from "vitest";
import renderSystem from "./index.js";
import type { Graph, Issue, ReadFile, Reading } from "@/types/systemGraph/read/index.js";
import type { KeyPath } from "@/types/systemGraph/index.js";

function makeFile(path: string, text: string, keyPath: string | null = null): ReadFile & { text: string } {
	return { path, text, keyPath: keyPath as KeyPath | null };
}

function makeBrokenIssue(file: string, message: string): Issue {
	return { kind: "broken-rule", rule: "misplaced-file", file, message };
}

function makeSuspectIssue(file: string, message: string): Issue {
	return { kind: "suspect", rule: "channel-never-enqueued", file, message, component: "api" as KeyPath, item: "jobs" as never };
}

function makeReading({ files = [], issues = [] }: { files?: ReadFile[]; issues?: Issue[] }): Reading {
	return { graph: {} as Graph, issues, files };
}

const system = makeFile(".aide/system.aide", "---\nname: Suite\n---\n", null);
const api = makeFile("component/api/component.aide", "---\nrole: api\n---\n", "api");
const worker = makeFile("component/api/component/worker/component.aide", "---\nrole: worker\n---\n", "api/worker");
const apiBeta = makeFile("component/ab/component.aide", "---\nrole: ab\n---\n", "ab");

describe("renderSystem", () => {
	it("renders every file in order under its label, with the file count in the title", () => {
		const out = renderSystem({ reading: makeReading({ files: [system, api, worker] }), target: ".", title: "Suite system project" });

		expect(out).toBe(
			[
				"Suite system project — 3 files",
				"",
				"=== system · .aide/system.aide ===",
				system.text,
				"=== api · component/api/component.aide ===",
				api.text,
				"=== api/worker · component/api/component/worker/component.aide ===",
				worker.text,
			].join("\n"),
		);
	});

	it("uses the singular for one file", () => {
		const out = renderSystem({ reading: makeReading({ files: [system] }), target: ".", title: "T" });

		expect(out.split("\n")[0]).toBe("T — 1 file");
	});

	it.each([
		["a CRLF text", "---\r\nname: A\r\n---\r\n"],
		["trailing spaces", "line one   \n  indented  \n"],
		["no final newline", "no newline at the end"],
	])("returns %s byte for byte", (_name, text) => {
		const file = makeFile(".aide/system.aide", text);
		const out = renderSystem({ reading: makeReading({ files: [file] }), target: ".", title: "T" });

		expect(out).toBe(`T — 1 file\n\n=== system · .aide/system.aide ===\n${text}`);
	});

	it("renders a component folder and its parts only, not a sibling sharing the prefix or the system file", () => {
		const out = renderSystem({ reading: makeReading({ files: [system, api, worker, apiBeta] }), target: "component/api", title: "T" });

		expect(out).toContain("component/api/component.aide");
		expect(out).toContain("component/api/component/worker/component.aide");
		expect(out).not.toContain("component/ab/component.aide");
		expect(out).not.toContain(".aide/system.aide");
		expect(out.split("\n")[0]).toBe("T — 2 files");
	});

	it("renders just one file when the target is that file's path", () => {
		const out = renderSystem({ reading: makeReading({ files: [system, api, worker] }), target: "component/api/component/worker/component.aide", title: "T" });

		expect(out).toBe(`T — 1 file\n\n=== api/worker · component/api/component/worker/component.aide ===\n${worker.text}`);
	});

	it("renders an unreadable file as a could-not-be-read line", () => {
		const unreadable: ReadFile = { path: "component/api/component.aide", unreadable: "EACCES", keyPath: "api" as KeyPath };
		const out = renderSystem({ reading: makeReading({ files: [unreadable] }), target: ".", title: "T" });

		expect(out).toContain("=== api · component/api/component.aide ===\n(could not be read: EACCES)");
	});

	it("lists broken-rule issues in scope under a Broken block, in the reading's order", () => {
		const issues = [makeBrokenIssue("component/api/extra/component.aide", "misplaced one"), makeBrokenIssue("component/api/z.aide", "second")];
		const out = renderSystem({ reading: makeReading({ files: [api], issues }), target: ".", title: "T" });

		expect(out.endsWith("\nBroken (2):\n  component/api/extra/component.aide — misplaced one\n  component/api/z.aide — second")).toBe(true);
	});

	it("leaves out broken issues outside the scope and suspect issues always", () => {
		const issues = [makeBrokenIssue("component/ab/stray.aide", "elsewhere"), makeSuspectIssue("component/api/component.aide", "never enqueued")];
		const out = renderSystem({ reading: makeReading({ files: [api, apiBeta], issues }), target: "component/api", title: "T" });

		expect(out).not.toContain("Broken");
		expect(out).not.toContain("never enqueued");
		expect(out).not.toContain("elsewhere");
	});

	it("draws no Broken block for a reading with no broken issues", () => {
		const out = renderSystem({ reading: makeReading({ files: [system] }), target: ".", title: "T" });

		expect(out).not.toContain("Broken");
	});

	it("renders the no-files line for an empty scope", () => {
		const out = renderSystem({ reading: makeReading({ files: [system] }), target: "component/none", title: "T" });

		expect(out).toBe("No system or component files under component/none.");
	});

	it("names a misplaced file in an otherwise empty scope after the no-files line", () => {
		const issues = [makeBrokenIssue("component/api/extra/component.aide", "misplaced one")];
		const out = renderSystem({ reading: makeReading({ files: [system], issues }), target: "component/api/extra", title: "T" });

		expect(out).toBe("No system or component files under component/api/extra.\n\nBroken (1):\n  component/api/extra/component.aide — misplaced one");
	});
});
