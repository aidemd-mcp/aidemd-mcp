import { exec } from "node:child_process";
import { promisify } from "node:util";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import type { Result } from "@/types/index.js";
import type { ReadVersionCode } from "../types/index.js";
import parseListing from "./parseListing/index.js";

const execAsync = promisify(exec);

/**
 * Asks npm which version of the aide package is installed globally: runs `npm ls -g <name>
 * --depth=0 --json` with a 30-second timeout and reads the version out of its listing. The JSON on
 * stdout is read whatever npm's exit code (npm exits non-zero for a listing with problems and
 * still prints it). npm is an outside process that fails for outside reasons, so every failure
 * comes back as an error instead of a throw, and the caller decides what it means.
 *
 * Error codes:
 * - `timed-out`: npm did not answer within 30 seconds.
 * - `npm-unavailable`: npm could not be run, or printed nothing.
 * - `not-installed`: npm's listing does not hold the package.
 * - `unreadable`: npm's listing was not JSON, or had no version for the package.
 */
export default async function readInstalledVersion(): Promise<Result<string, ReadVersionCode>> {
	let stdout: string;
	try {
		({ stdout } = await execAsync(`npm ls -g ${aidePackage.name} --depth=0 --json`, { timeout: 30000 }));
	} catch (cause) {
		const failure = cause as { killed?: boolean; stdout?: unknown };
		if (failure.killed === true) {
			return { error: { code: "timed-out", message: "npm ls -g did not answer within 30 seconds", cause } };
		}
		if (typeof failure.stdout !== "string" || failure.stdout.trim() === "") {
			return { error: { code: "npm-unavailable", message: "npm could not be run", cause } };
		}
		stdout = failure.stdout;
	}

	if (stdout.trim() === "") return { error: { code: "npm-unavailable", message: "npm ls -g printed nothing" } };
	return parseListing(stdout);
}
