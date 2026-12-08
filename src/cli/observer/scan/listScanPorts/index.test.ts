import { afterEach, beforeEach, describe, expect, it } from "vitest";
import protocol from "@/service/session/records/shared/protocol/index.js";
import listScanPorts from "./index.js";

describe("listScanPorts", () => {
	let original: string | undefined;

	beforeEach(() => {
		original = process.env[protocol.portEnvVar];
		delete process.env[protocol.portEnvVar];
	});

	afterEach(() => {
		if (original === undefined) delete process.env[protocol.portEnvVar];
		else process.env[protocol.portEnvVar] = original;
	});

	it("is the protocol list with no note when the setting is absent", () => {
		expect(listScanPorts()).toEqual({ ports: [...protocol.ports], note: null });
	});

	it("puts a valid environment port first, once, with no note", () => {
		process.env[protocol.portEnvVar] = "31000";
		expect(listScanPorts()).toEqual({ ports: [31000, ...protocol.ports], note: null });
	});

	it("does not repeat an environment port that is on the list", () => {
		process.env[protocol.portEnvVar] = String(protocol.ports[3]);
		const { ports } = listScanPorts();
		expect(ports[0]).toBe(protocol.ports[3]);
		expect(ports.filter((port) => port === protocol.ports[3])).toHaveLength(1);
		expect(ports).toHaveLength(protocol.ports.length);
	});

	it("scans the list only and names the unusable value", () => {
		process.env[protocol.portEnvVar] = "abc";
		const { ports, note } = listScanPorts();
		expect(ports).toEqual([...protocol.ports]);
		expect(note).toBe(
			`AIDE_OBSERVER_PORT is set to an unusable value (AIDE_OBSERVER_PORT must be an integer from 1 to 65535; got "abc".); scanned the list only.`,
		);
	});
});
