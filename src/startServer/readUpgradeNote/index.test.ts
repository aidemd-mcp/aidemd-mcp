import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import readUpgradeNote from "./index.js";

const EXPECTED =
	"This project's AIDE skills are older than this server: they still call aide_observer_start, which it no longer has. Before running /aide, run the aide-upgrade skill and follow it to the end, then ask the user to start a new session. The old aide-observer skill's stop for missing observer tools does not apply while upgrading.";

describe("readUpgradeNote", () => {
	let root: string;
	const skillDir = () => join(root, ".claude", "skills", "aide-observer");

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "aide-upgrade-note-"));
	});

	afterEach(() => {
		rmSync(root, { recursive: true, force: true });
	});

	it("returns the exact note when the skill still calls aide_observer_start", async () => {
		mkdirSync(skillDir(), { recursive: true });
		writeFileSync(join(skillDir(), "SKILL.md"), "Call aide_observer_start first.\n", "utf-8");

		expect(await readUpgradeNote({ root })).toBe(EXPECTED);
	});

	it("returns null when the skill names only the new tools", async () => {
		mkdirSync(skillDir(), { recursive: true });
		writeFileSync(join(skillDir(), "SKILL.md"), "Call aide_orchestration_begin first.\n", "utf-8");

		expect(await readUpgradeNote({ root })).toBeNull();
	});

	it("returns null when the skill file is missing", async () => {
		expect(await readUpgradeNote({ root })).toBeNull();
	});

	it("returns null when the skill path cannot be read as a file", async () => {
		mkdirSync(join(skillDir(), "SKILL.md"), { recursive: true });

		expect(await readUpgradeNote({ root })).toBeNull();
	});

	it("reads only the aide-observer skill, not other skills", async () => {
		const other = join(root, ".claude", "skills", "aide-orchestrator");
		mkdirSync(other, { recursive: true });
		writeFileSync(join(other, "SKILL.md"), "aide_observer_start\n", "utf-8");

		expect(await readUpgradeNote({ root })).toBeNull();
	});
});
