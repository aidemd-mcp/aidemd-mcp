import { describe, it, expect } from "vitest";
import brainContract from "@/service/brainContract/index.js";
import { parseBrainAideFromString } from "@/service/parseBrainAide/index.js";
import type { BrainSectionMarker } from "@/types/index.js";
import obsidianBrainAideTemplate from "../obsidianBrainAideTemplate/index.js";
import fingerprintSection from "../fingerprintSection/index.js";
import outdatedTemplateSections from "./index.js";

/** The current template's fingerprint for every contract marker (status-based kanban seeds). */
const CURRENT_FINGERPRINTS: Record<BrainSectionMarker, string> = {
	orientation: "41f45e7eb591bf0fd9d3d890cb3853354fef2c6cf8a5e98158b61e24fcb6f52c",
	config: "0cdc9822ab66fee0c019ec6c0c6131cf047e89d158d0d13b1e196c49f0c24c13",
	"playbook-index": "078d3c940dac5d2f7766de53eab609c3873c67def757c7fec345418cffff6c75",
	"study-playbook": "884ac5fa4ab21bb9e6ab221eee6f0bf6f01d81da40d7e4c51315e62e2948c7d9",
	"update-playbook": "06d4b538fb870eec652fec875b62856b1cee6bab0056f635d9525a69f4ac60b3",
	"research-index": "c1ccc5f8bde739bdcb43c95c31da04de3d492eb11542fd173eb578bce7540192",
	"kanban-index": "e0449d0623be03561cf9b66b75333f379e3b9e348b2f3d70fdc5cde3e88beb48",
	"kanban-create": "71f482649a65a8b2f710ad322ec8539ee4686f2c7d953eff8169c8945cbbbb01",
	"kanban-work": "13ed26436610560c0834291cefec58ec88606d826c38e09bcf45fe4a50f0c564",
	"kanban-manage": "76ab85801ebb11932dad5f06ca131a6496d717e6e78d65d702c2a7c003e458d5",
	"kanban-move": "45a79e0ba250cc25d1d6241d5bea91220f654d6160233e43fe552cbf63fbf178",
	"kanban-complete": "7b8d8eeb5edec147a1eac285cc565ba16e8368e29320008585822fadcda74da0",
	"kanban-stash": "627d09595fffe608edd98a5caf4feeeb8db51b7ee67860247346d68170653268",
	"kanban-review": "8381437b9d98c8b49dd773210a50970fd602a7610cbc5f7ef674e390f969ff3b",
	"kanban-plan-sprint": "e6f370a24a7b74742ab41f855f8a12f889cbc87162067a5492ef5fa3203c923f",
	"kanban-start-sprint": "ec78aa6acbba0280da186512a4324d2bbbef1e15a6df00bee434a1abc7d896b2",
	"kanban-close-sprint": "97124fcd9e93d71a423f2c12e3e7a0bb4b32a2e3ce6ab0507dd5dfd9d31159b5",
	"kanban-epic": "6570c2bafb0cd19a6b7da1af214ba17cc92151a9ea9fb1ce281312e590f1c409",
	"research-rubric": "d6776eaccffbfddd4f86cbd48ab5b121cdd6f2f13eb1faf7d6d387f8614d815d",
	"research-template": "f1e5809b1f2fcca1e1f07d8a25c6567ba9ccaa2074feb3b2927de287289a5157",
	"projects-hub": "62717ba63268d8430ee13649dc8592891c004e737a1960acc42e88a02123ed42",
	"project-note": "58419e458095e049365197d918c39f97016183f8ab99049c67b681086dfa84af",
};

const parsed = parseBrainAideFromString(obsidianBrainAideTemplate());
if (parsed.kind !== "ok") {
	throw new Error(`Bundled template did not parse: ${parsed.kind}`);
}
const templateSections = parsed;

const markers = brainContract.map((entry) => entry.marker);
const recorded = Object.entries(outdatedTemplateSections) as [
	BrainSectionMarker,
	readonly { fingerprint: string; seenIn: string }[],
][];

describe("outdatedTemplateSections", () => {
	it("is keyed only by brainContract markers", () => {
		for (const [marker] of recorded) {
			expect(markers).toContain(marker);
		}
	});

	it("records 64-char lowercase hex fingerprints with a seenIn label, unique within a marker", () => {
		for (const [marker, versions] of recorded) {
			const fingerprints = versions.map((v) => v.fingerprint);
			for (const version of versions) {
				expect(version.fingerprint, marker).toMatch(/^[0-9a-f]{64}$/);
				expect(version.seenIn.length, marker).toBeGreaterThan(0);
			}
			expect(new Set(fingerprints).size, marker).toBe(fingerprints.length);
		}
	});

	it("never records the current template's own fingerprint", () => {
		for (const entry of brainContract) {
			const current = fingerprintSection(templateSections[entry.field]);
			const listed = (outdatedTemplateSections[entry.marker] ?? []).map((v) => v.fingerprint);
			expect(listed, entry.marker).not.toContain(current);
		}
	});

	it.each(markers)("pins the current template fingerprint of section %s", (marker) => {
		const entry = brainContract.find((e) => e.marker === marker)!;
		const actual = fingerprintSection(templateSections[entry.field]);
		expect(
			actual,
			`Template section "${marker}" changed: append its previous fingerprint to outdatedTemplateSections, then update this pin.`,
		).toBe(CURRENT_FINGERPRINTS[marker]);
	});
});
