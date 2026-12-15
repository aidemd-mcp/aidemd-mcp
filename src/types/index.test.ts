import { describe, it, expectTypeOf } from "vitest";
import type { AideFileType, ProjectType, ValidationWarning } from "./index.js";

describe("shared vocabulary unions", () => {
	it("AideFileType names the six kinds classifyFile emits", () => {
		expectTypeOf<AideFileType>().toEqualTypeOf<"intent" | "research" | "todo" | "plan" | "system" | "component">();
	});

	it("ProjectType is app or system", () => {
		expectTypeOf<ProjectType>().toEqualTypeOf<"app" | "system">();
	});

	it("ValidationWarning kind includes misplaced-spec", () => {
		expectTypeOf<"misplaced-spec">().toExtend<ValidationWarning["kind"]>();
	});
});
