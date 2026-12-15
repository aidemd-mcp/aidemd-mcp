import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AllowedFolder } from "@/types/readAccess/index.js";

type StateModule = typeof import("./index.js");

/** Loads a fresh copy of the state module, so no test sees another test's writes. */
async function loadFreshState(): Promise<StateModule["default"]> {
	vi.resetModules();
	return (await import("./index.js")).default;
}

/** Builds a valid `AllowedFolder`; the default is a `system-root` allow, which needs no details. */
function makeAllowedFolder(overrides: Partial<AllowedFolder> = {}): AllowedFolder {
	return { label: "Brain", reason: "system-root", ...overrides } as AllowedFolder;
}

const dottedFolder = "V:\\Code\\Me\\brain.md";

beforeEach(() => {
	vi.resetModules();
});

describe("state instance", () => {
	it("is one shared instance: two imports return the same object and see each other's writes", async () => {
		const first = (await import("./index.js")).default;
		const second = (await import("./index.js")).default;
		expect(first).toBe(second);

		first.update("readAccess.allowed", (current) => ({ ...current, [dottedFolder]: makeAllowedFolder() }));
		expect(second.get("readAccess.allowed")[dottedFolder]).toEqual(makeAllowedFolder());
	});

	it("starts with an empty readAccess", async () => {
		const state = await loadFreshState();
		expect(state.get("readAccess")).toEqual({ allowed: {} });
	});

	it("reads a write back keyed by the folder's own path, dots and drive colon kept whole", async () => {
		const state = await loadFreshState();
		const entry = makeAllowedFolder({ label: "Brain notes" });
		state.update("readAccess.allowed", (current) => ({ ...current, [dottedFolder]: entry }));

		const allowed = state.get("readAccess.allowed");
		expect(allowed[dottedFolder]).toEqual(entry);
		expect(Object.keys(allowed)).toEqual([dottedFolder]);
	});

	it("freezes the stored record and its entries, so a write in place throws", async () => {
		const state = await loadFreshState();
		state.update("readAccess.allowed", (current) => ({ ...current, [dottedFolder]: makeAllowedFolder() }));

		const allowed = state.get("readAccess.allowed");
		expect(Object.isFrozen(allowed)).toBe(true);
		expect(Object.isFrozen(allowed[dottedFolder])).toBe(true);
		expect(() => {
			(allowed as Record<string, AllowedFolder>)["V:\\other"] = makeAllowedFolder();
		}).toThrow(TypeError);
	});

	it("tells subscribers only about real changes, judged by content", async () => {
		const state = await loadFreshState();
		const listener = vi.fn();
		state.subscribe("readAccess", listener);

		state.set("readAccess.allowed", { [dottedFolder]: makeAllowedFolder() });
		expect(listener).toHaveBeenCalledTimes(1);

		state.set("readAccess.allowed", { [dottedFolder]: makeAllowedFolder() });
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it("is rebuilt at each start: a fresh import after a write is empty again", async () => {
		const state = await loadFreshState();
		state.update("readAccess.allowed", (current) => ({ ...current, [dottedFolder]: makeAllowedFolder() }));
		expect(Object.keys(state.get("readAccess.allowed"))).toHaveLength(1);

		const restarted = await loadFreshState();
		expect(restarted.get("readAccess")).toEqual({ allowed: {} });
	});

	it("imports only the package and the domain's types", () => {
		const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
		const specifiers = [...source.matchAll(/^import\s[^;]*?from\s+"([^"]+)";/gm)].map((match) => match[1]);
		expect(specifiers).toEqual(["@aidemd-mcp/state", "@/types/readAccess/index.js"]);
		expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
	});
});

/** Compile-time checks, enforced by `npx tsc --noEmit`; never called, so nothing here runs. */
async function typedPathChecks(folder: string): Promise<void> {
	const state = await loadFreshState();

	state.get("readAccess.allowed");

	// @ts-expect-error a misspelled path does not compile
	state.get("readAccess.alowed");

	// No check that a path into an entry's fields fails: the package's `${string}` key segment also matches "<folder>.reason",
	// so `readAccess.allowed.${folder}.reason` compiles (brief commitment #4). The rule is kept by reading the whole record instead.
	// @ts-expect-error a user-request entry without details is not an AllowedFolder
	state.set("readAccess.allowed", { [folder]: { label: "Brain", reason: "user-request" } });
}
void typedPathChecks;
