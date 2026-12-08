import { exec } from "node:child_process";
import { promisify } from "node:util";
import type { Result } from "@/types/index.js";

const execAsync = promisify(exec);

/**
 * Asks npm for its global folder: runs `npm root -g` once, with a 10-second
 * timeout, and returns the trimmed folder. npm is an outside process that fails
 * for outside reasons, so every failure comes back as an error instead of a throw,
 * and the caller decides what it means.
 *
 * Error codes:
 * - `timed-out`: npm did not answer within 10 seconds.
 * - `npm-unavailable`: npm could not be run (missing, or failed to start or exit cleanly).
 * - `no-output`: npm ran but printed no folder.
 */
export default async function askNpmRoot(): Promise<Result<string, "npm-unavailable" | "timed-out" | "no-output">> {
	let stdout: string;
	try {
		({ stdout } = await execAsync("npm root -g", { timeout: 10000 }));
	} catch (cause) {
		if ((cause as { killed?: boolean }).killed === true) {
			return { error: { code: "timed-out", message: "npm root -g did not answer within 10 seconds", cause } };
		}
		return { error: { code: "npm-unavailable", message: "npm could not be run", cause } };
	}

	const root = stdout.trim();
	if (root === "") return { error: { code: "no-output", message: "npm root -g printed no folder" } };
	return { data: root };
}
