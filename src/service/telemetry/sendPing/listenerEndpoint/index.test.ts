import { describe, it, expect } from "vitest";
import { listenerOrigin } from "@aidemd-mcp/telemetry-contract";
import listenerEndpoint from "./index.js";

describe("listenerEndpoint", () => {
	it("is the contract's listener origin followed by /ping", () => {
		expect(listenerEndpoint).toBe(`${listenerOrigin}/ping`);
	});

	it("is the published listener address, so a contract bump that moves it is looked at", () => {
		expect(listenerEndpoint).toBe("https://telemetry.aidemd.dev/ping");
	});
});

describe("the test-process guard on the listener (vitest.setup.ts)", () => {
	it("rejects a string address", async () => {
		await expect(globalThis.fetch(listenerEndpoint, { method: "POST" })).rejects.toThrow(/never reach the telemetry listener/);
	});

	it("rejects a URL object", async () => {
		await expect(globalThis.fetch(new URL(listenerEndpoint), { method: "POST" })).rejects.toThrow(/never reach the telemetry listener/);
	});

	it("rejects a Request", async () => {
		await expect(globalThis.fetch(new Request(listenerEndpoint, { method: "POST" }))).rejects.toThrow(/never reach the telemetry listener/);
	});
});
