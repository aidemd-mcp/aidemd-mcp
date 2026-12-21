import { describe, it, expect, vi } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ServiceError from "@/error/index.js";

const { find } = vi.hoisted(() => ({ find: vi.fn() }));
vi.mock("@/service/readAccess/find/index.js", () => ({ default: find }));

import read from "./index.js";

describe("read — the read-access check fails", () => {
	it("says the check failed, with the entry's English message, and reads nothing", async () => {
		const error = new ServiceError(ServiceError.error.UNEXPECTED);
		find.mockResolvedValue({ error });
		const root = await mkdtemp(join(tmpdir(), "aide-read-find-"));
		const elsewhere = await mkdtemp(join(tmpdir(), "aide-read-find-outside-"));
		const outside = join(elsewhere, ".aide");
		await writeFile(outside, "Outside text");

		try {
			const result = await read(root, outside);

			expect(result.content).toBe(`Could not check whether ${outside} may be read: ${error.details.en}`);
			expect(result.content).not.toContain("Outside text");
			expect(result.siblings).toEqual([]);
			expect(result.links).toEqual([]);
		} finally {
			await rm(root, { recursive: true, force: true });
			await rm(elsewhere, { recursive: true, force: true });
		}
	});
});
