import { describe, it, expect } from "vitest";
import type { GraphComponent } from "@/types/systemGraph/legacy/index.js";
import resolveConsumes from "./index.js";

function surface(name: string) {
	return { name, description: "A surface.", kind: "http" as const, auth: ["none" as const] };
}

function make(path: string, consumes: string[] = [], provides: string[] = []): GraphComponent {
	const segments = path.split("/");
	return {
		path,
		parent: segments.length > 1 ? segments.slice(0, -1).join("/") : null,
		file: `component/${segments.join("/component/")}/component.aide`,
		page: {
			source: "https://github.com/o/r",
			description: "A component.",
			consumes,
			provides: provides.map(surface),
		},
	};
}

describe("resolveConsumes", () => {
	it("resolves across depths", () => {
		const components = [
			make("aidemd-mcp", ["aidemd-supervisor/bridge/surface/notice"]),
			make("aidemd-supervisor"),
			make("aidemd-supervisor/bridge", [], ["notice"]),
		];
		const result = resolveConsumes({ components });
		expect(result.faults).toEqual([]);
		expect(result.consumes).toEqual([
			{
				consumer: "aidemd-mcp",
				reference: "aidemd-supervisor/bridge/surface/notice",
				provider: "aidemd-supervisor/bridge",
				surface: "notice",
				resolution: "resolved",
			},
		]);
	});

	it("keeps two components named api apart", () => {
		const components = [
			make("aidemd-cloud"),
			make("aidemd-cloud/api", [], ["cloud-api"]),
			make("aidemd-supervisor"),
			make("aidemd-supervisor/api", [], ["supervisor-api"]),
			make("consumer", ["aidemd-cloud/api/surface/cloud-api", "aidemd-supervisor/api/surface/cloud-api"]),
		];
		const { consumes, faults } = resolveConsumes({ components });
		expect(consumes.map((c) => c.resolution)).toEqual(["resolved", "unresolved"]);
		expect(faults).toHaveLength(1);
		expect(faults[0]?.message).toBe(
			"consumer consumes aidemd-supervisor/api/surface/cloud-api, but aidemd-supervisor/api provides no surface named cloud-api.",
		);
	});

	it("marks a missing provider unresolved with one fault on the consumer", () => {
		const components = [make("a", ["ghost/surface/x"])];
		const { consumes, faults } = resolveConsumes({ components });
		expect(consumes[0]?.resolution).toBe("unresolved");
		expect(faults).toEqual([
			{
				file: "component/a/component.aide",
				rule: "unresolved-consume",
				message: "a consumes ghost/surface/x, but no component ghost exists.",
				component: "a",
				surface: "ghost/surface/x",
			},
		]);
	});

	it("marks a missing surface unresolved with one fault", () => {
		const components = [make("a", ["b/surface/nope"]), make("b", [], ["other"])];
		const { consumes, faults } = resolveConsumes({ components });
		expect(consumes[0]?.resolution).toBe("unresolved");
		expect(faults).toHaveLength(1);
		expect(faults[0]?.rule).toBe("unresolved-consume");
	});

	it("marks a provider with a null page provider-invalid and adds no fault", () => {
		const provider: GraphComponent = { path: "b", parent: null, file: "component/b/component.aide", page: null };
		const { consumes, faults } = resolveConsumes({ components: [make("a", ["b/surface/x"]), provider] });
		expect(consumes[0]?.resolution).toBe("provider-invalid");
		expect(faults).toEqual([]);
	});

	it("adds nothing for a consumer with a null page", () => {
		const consumer: GraphComponent = { path: "a", parent: null, file: "component/a/component.aide", page: null };
		expect(resolveConsumes({ components: [consumer] })).toEqual({ consumes: [], faults: [] });
	});
});
