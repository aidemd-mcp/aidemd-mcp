import { describe, expect, it } from "vitest";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import protocol from "@/service/session/records/shared/protocol/index.js";
import formatUsage from "./index.js";

describe("formatUsage", () => {
	const usage = formatUsage();

	it("names the command, --detach, --port and the global and local launcher forms", () => {
		expect(usage).toContain("observer start [--detach] [--port <n>]");
		expect(usage).toContain("aidemd-mcp observer start");
		expect(usage).toContain(`npx -y ${aidePackage.name}@<version> observer start`);
		expect(usage).toContain(protocol.portEnvVar);
	});

	it("builds the port range from protocol.ports", () => {
		const first = protocol.ports[0];
		const last = protocol.ports[protocol.ports.length - 1];
		expect(usage).toContain(`then ports ${first} to ${last}`);
	});

	it("states the exit codes", () => {
		expect(usage).toContain("Exit codes: 0 served and stopped, started in the background, or already running, 1 not started");
		expect(usage).toContain("2 usage.");
	});

	it("names neither --kanban, --brain nor the view command", () => {
		expect(usage).not.toContain("--kanban");
		expect(usage).not.toContain("--brain");
		expect(usage).not.toContain("aidemd-mcp view");
	});

	it.each([aidePackage.name, ...aidePackage.formerNames])("never contains the %s@latest launcher", (name) => {
		expect(usage).not.toContain(`${name}@latest`);
	});
});
