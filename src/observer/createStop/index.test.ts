import { createServer, type Server } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StreamHub } from "../types/index.js";
import createStop from "./index.js";

let server: Server;
let work: string;

function makeHub(): StreamHub {
	return { subscribe: vi.fn(), broadcast: vi.fn(), closeAll: vi.fn(), size: vi.fn().mockReturnValue(0) };
}

beforeEach(async () => {
	work = await mkdtemp(join(tmpdir(), "aide-createstop-"));
	server = createServer((_req, res) => res.end());
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});

afterEach(async () => {
	if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
	await rm(work, { recursive: true, force: true });
});

describe("createStop", () => {
	it("closes the hub and the server", async () => {
		const hub = makeHub();
		const { stop, attach } = createStop({ hub });
		attach(server);
		await stop();
		expect(hub.closeAll).toHaveBeenCalledTimes(1);
		expect(server.listening).toBe(false);
	});

	it("keeps observer.json, byte for byte, so the next start reuses its port and token", async () => {
		const observerFile = join(work, "observer.json");
		const bytes = JSON.stringify({ address: "http://127.0.0.1:24680", port: 24680, token: "t".repeat(64), pid: process.pid, version: "1.0.0" });
		await writeFile(observerFile, bytes);
		const { stop, attach } = createStop({ hub: makeHub() });
		attach(server);
		await stop();
		expect(await readFile(observerFile, "utf8")).toBe(bytes);
	});

	it("is safe to call twice and does the work once", async () => {
		const hub = makeHub();
		const { stop, attach } = createStop({ hub });
		attach(server);
		const first = stop();
		const second = stop();
		expect(second).toBe(first);
		await first;
		await stop();
		expect(hub.closeAll).toHaveBeenCalledTimes(1);
	});

	it("resolves stopped once the first stop finishes, whoever triggered it", async () => {
		const { stop, stopped, attach } = createStop({ hub: makeHub() });
		attach(server);
		let settled = false;
		void stopped.then(() => {
			settled = true;
		});
		await Promise.resolve();
		expect(settled).toBe(false);
		await stop();
		await stopped;
		expect(settled).toBe(true);
	});

	it("stops without a server when none was attached", async () => {
		const hub = makeHub();
		const { stop } = createStop({ hub });
		await stop();
		expect(hub.closeAll).toHaveBeenCalledTimes(1);
		expect(server.listening).toBe(true);
	});

	it("installs no SIGINT or SIGTERM handler, before or after stop", async () => {
		const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")];
		const { stop, attach } = createStop({ hub: makeHub() });
		attach(server);
		expect([process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")]).toEqual(before);
		await stop();
		expect([process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")]).toEqual(before);
	});
});
