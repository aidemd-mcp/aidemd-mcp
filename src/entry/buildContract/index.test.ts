import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("buildContract", () => {
	let root: string;

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "build-contract-"));
		const folder = join(root, "packages/system-specification-graph-contract");
		mkdirSync(join(folder, "dist"), { recursive: true });
		writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "@example/made-up", version: "9.8.7" }));
		vi.spyOn(process, "cwd").mockReturnValue(root);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		rmSync(root, { recursive: true, force: true });
	});

	it("writes the two schemas, each with an $id built from the package's name and version", async () => {
		await import("./index.js");

		const dist = join(root, "packages/system-specification-graph-contract/dist");
		expect(readdirSync(dist).sort()).toEqual(["component.schema.json", "system.schema.json"]);
		for (const key of ["system", "component"]) {
			const document = JSON.parse(readFileSync(join(dist, `${key}.schema.json`), "utf8"));
			expect(document.$id).toBe(`https://unpkg.com/@example/made-up@9.8.7/dist/${key}.schema.json`);
			expect(document.title).toBe(`${key}.aide`);
		}
	});
});
