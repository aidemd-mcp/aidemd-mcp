import { describe, it, expectTypeOf } from "vitest";
import type { CheckVerdict, Holder, SessionRef } from "./index.js";

describe("session guard types", () => {
	it("CheckVerdict narrows on verdict", () => {
		const read = (v: CheckVerdict) => {
			if (v.verdict === "halt") {
				expectTypeOf(v.holders).toEqualTypeOf<Holder[]>();
			} else if (v.verdict === "error") {
				expectTypeOf(v.cause).toEqualTypeOf<string>();
			} else {
				expectTypeOf(v).toEqualTypeOf<{ verdict: "clean" }>();
			}
		};
		expectTypeOf(read).parameter(0).toEqualTypeOf<CheckVerdict>();
		expectTypeOf<CheckVerdict["verdict"]>().toEqualTypeOf<"clean" | "halt" | "error">();
	});

	it("SessionRef has exactly the two variants", () => {
		expectTypeOf<SessionRef>().toEqualTypeOf<{ sessionId: string } | { claudeSessionId: string }>();
	});
});
