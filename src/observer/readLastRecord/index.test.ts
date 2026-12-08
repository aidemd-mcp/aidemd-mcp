import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import readLastRecord from "./index.js";

let work: string;
let observerFile: string;

beforeEach(async () => {
	work = await mkdtemp(join(tmpdir(), "aide-lastrecord-"));
	observerFile = join(work, "observer.json");
});

afterEach(async () => {
	await rm(work, { recursive: true, force: true });
});

describe("readLastRecord", () => {
	it("is null when the file is missing", async () => {
		expect(await readLastRecord({ observerFile })).toBeNull();
	});

	it("is null for bad JSON", async () => {
		await writeFile(observerFile, "{nope");
		expect(await readLastRecord({ observerFile })).toBeNull();
	});

	it("is null for JSON that misses the record schema", async () => {
		await writeFile(observerFile, JSON.stringify({ address: "http://127.0.0.1:24680" }));
		expect(await readLastRecord({ observerFile })).toBeNull();
	});

	it("returns a record whose pid is not a running process", async () => {
		const record = { address: "http://127.0.0.1:24681", port: 24681, token: "t".repeat(64), pid: 2_147_483_000, version: "1.0.0" };
		await writeFile(observerFile, JSON.stringify(record));

		expect(await readLastRecord({ observerFile })).toMatchObject({ port: 24681, token: record.token, pid: record.pid });
	});
});
