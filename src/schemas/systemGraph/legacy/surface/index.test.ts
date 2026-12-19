import { describe, it, expect } from "vitest";
import surfaceSchema from "./index.js";

function makeSurface(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		name: "session-records",
		description: "The session records the observer reads.",
		kind: "files",
		auth: ["local-user"],
		...overrides,
	};
}

describe("surfaceSchema", () => {
	it("accepts the factory surface", () => {
		expect(surfaceSchema.safeParse(makeSurface()).success).toBe(true);
	});

	it("accepts docs as an https URL", () => {
		expect(surfaceSchema.safeParse(makeSurface({ docs: "https://aidemd.dev/docs/session" })).success).toBe(true);
	});

	it("accepts several distinct auth methods", () => {
		expect(surfaceSchema.safeParse(makeSurface({ auth: ["bearer", "session"] })).success).toBe(true);
	});

	it.each(["name", "description", "kind", "auth"])("rejects a missing %s and names it in the issue path", (key) => {
		const surface = makeSurface();
		delete surface[key];
		const result = surfaceSchema.safeParse(surface);
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual([key]);
	});

	it("rejects an unknown key", () => {
		const result = surfaceSchema.safeParse(makeSurface({ owner: "me" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
	});

	it("rejects a kind outside the list", () => {
		const result = surfaceSchema.safeParse(makeSurface({ kind: "rest" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["kind"]);
	});

	it("rejects an empty auth list with its message", () => {
		const result = surfaceSchema.safeParse(makeSurface({ auth: [] }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["auth"]);
		expect(result.error?.issues[0]?.message).toBe("must name at least one authentication method");
	});

	it("rejects a bare string auth", () => {
		const result = surfaceSchema.safeParse(makeSurface({ auth: "bearer" }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["auth"]);
	});

	it("rejects a repeated auth method at the repeat's index", () => {
		const result = surfaceSchema.safeParse(makeSurface({ auth: ["bearer", "bearer"] }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["auth", 1]);
		expect(result.error?.issues[0]?.message).toBe("names bearer more than once");
	});

	it("rejects none combined with another method", () => {
		const result = surfaceSchema.safeParse(makeSurface({ auth: ["none", "bearer"] }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["auth"]);
		expect(result.error?.issues[0]?.message).toBe("none cannot be combined with another authentication method");
	});

	it.each(["docs/api.md", "ftp://example.com/docs"])("rejects docs %j with its message", (docs) => {
		const result = surfaceSchema.safeParse(makeSurface({ docs }));
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.path).toEqual(["docs"]);
		expect(result.error?.issues[0]?.message).toBe("must be an http or https URL");
	});
});
