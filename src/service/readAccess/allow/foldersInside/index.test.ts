import { describe, it, expect } from "vitest";
import type { AllowedFolder } from "@/types/readAccess/index.js";
import foldersInside from "./index.js";

const entry: AllowedFolder = { label: "x", reason: "system-root" };

describe("foldersInside", () => {
	it("lists the allowed keys below the folder and not the folder itself", () => {
		const allowed = { "/a/brain": entry, "/a/brain/x": entry, "/a/brain/y/z": entry };
		expect(foldersInside({ allowed, folder: "/a/brain" }).sort()).toEqual(["/a/brain/x", "/a/brain/y/z"]);
	});

	it("leaves out prefix-sharing neighbours, the parent and unrelated folders", () => {
		const allowed = { "/a/brain-md": entry, "/a/brain.md": entry, "/a": entry, "/b/brain/x": entry };
		expect(foldersInside({ allowed, folder: "/a/brain" })).toEqual([]);
	});

	it("is empty for an empty record", () => {
		expect(foldersInside({ allowed: {}, folder: "/a/brain" })).toEqual([]);
	});
});
