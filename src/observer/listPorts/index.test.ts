import { describe, expect, it } from "vitest";
import protocol from "@/service/session/records/shared/protocol/index.js";
import listPorts from "./index.js";

describe("listPorts", () => {
	it("returns the list as is when the preferred port is its head", () => {
		expect(listPorts({ preferred: [protocol.ports[0]!] })).toEqual([...protocol.ports]);
	});

	it("moves a preferred port that is on the list to the front, once", () => {
		const preferred = protocol.ports[4]!;
		const listed = listPorts({ preferred: [preferred] });
		expect(listed[0]).toBe(preferred);
		expect(listed).toHaveLength(protocol.ports.length);
		expect(listed.slice(1)).toEqual(protocol.ports.filter((port) => port !== preferred));
	});

	it("puts a preferred port outside the list ahead of the whole list", () => {
		expect(listPorts({ preferred: [30001] })).toEqual([30001, ...protocol.ports]);
	});

	it("keeps several preferred ports in the order given, each once, ahead of the list", () => {
		expect(listPorts({ preferred: [30002, 30001, 30002] })).toEqual([30002, 30001, ...protocol.ports]);
	});

	it("puts the last recorded port, then the user's port, then the list", () => {
		const recorded = protocol.ports[3]!;
		expect(listPorts({ preferred: [recorded, 30001] })).toEqual([recorded, 30001, ...protocol.ports.filter((port) => port !== recorded)]);
	});

	it("is the list alone when nothing is preferred", () => {
		expect(listPorts({ preferred: [] })).toEqual([...protocol.ports]);
	});
});
