import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const assetsFolder = vi.hoisted(() => ({ path: "" }));
vi.mock("../locatePageAssets/index.js", () => ({ default: () => assetsFolder.path }));

import pageAssets from "../shared/pageAssets/index.js";
import loadPageFiles from "./index.js";

const workDir = mkdtempSync(join(tmpdir(), "aide-loadpagefiles-"));
afterAll(() => rmSync(workDir, { recursive: true, force: true }));

beforeEach(() => {
	assetsFolder.path = join(workDir, "assets");
	rmSync(assetsFolder.path, { recursive: true, force: true });
	mkdirSync(assetsFolder.path, { recursive: true });
});

describe("loadPageFiles", () => {
	it("loads both files with their exact bytes", async () => {
		writeFileSync(join(assetsFolder.path, "page.js"), "console.log(1)");
		writeFileSync(join(assetsFolder.path, "page.css"), "body{}");

		const files = await loadPageFiles();

		expect(files["page.js"]).toEqual({ kind: "loaded", body: Buffer.from("console.log(1)") });
		expect(files["page.css"]).toEqual({ kind: "loaded", body: Buffer.from("body{}") });
	});

	it("marks both files missing when the bundle is not built", async () => {
		assetsFolder.path = join(workDir, "not-built");

		const files = await loadPageFiles();

		expect(files).toEqual({ "page.js": { kind: "missing" }, "page.css": { kind: "missing" } });
	});

	it("marks a file that cannot be read as unreadable with a reason, and still loads the other", async () => {
		writeFileSync(join(assetsFolder.path, "page.js"), "console.log(1)");
		mkdirSync(join(assetsFolder.path, "page.css"));

		const files = await loadPageFiles();

		expect(files["page.js"]?.kind).toBe("loaded");
		const css = files["page.css"];
		expect(css?.kind).toBe("unreadable");
		expect(css?.kind === "unreadable" && css.reason.length > 0).toBe(true);
	});

	it("reads only the two page assets, never another file in the folder", async () => {
		writeFileSync(join(assetsFolder.path, "page.js"), "a");
		writeFileSync(join(assetsFolder.path, "page.css"), "b");
		writeFileSync(join(assetsFolder.path, "index.html"), "<p>secret</p>");

		const files = await loadPageFiles();

		expect(Object.keys(files)).toEqual(Object.keys(pageAssets.contentTypes));
		expect(files["index.html"]).toBeUndefined();
	});
});
