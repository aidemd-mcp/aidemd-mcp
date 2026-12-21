import { z } from "zod";
import readPackageVersion from "@/util/readPackageVersion/index.js";
import buildBrainState from "@/service/buildBrainState/index.js";
import { readBrainMigrationNotice } from "@/service/install/provisionBrain/index.js";
import readMachineId from "./readMachineId/index.js";
import resolveBehind from "./resolveBehind/index.js";
import resolveOnDisk from "./resolveOnDisk/index.js";
import resolveOutdated from "./resolveOutdated/index.js";
import type { InfoResult } from "@/types/index.js";

export const InfoInput = z.object({});

/**
 * Passive boot-time reporter called by the orchestrator at startup.
 *
 * Returns seven top-level fields (`serverVersion`, `onDisk`, `outdated`, `behind`,
 * `brain`, `brainMigration`, `machineId`), each covering a distinct concern:
 *
 * - `serverVersion` + `onDisk`: `serverVersion` is the version this process runs
 *   (read once at start); `onDisk` is the version installed on disk for the same
 *   package, with `newer` true when it is a newer version than the running one.
 *   `onDisk` is null when the version on disk cannot be read. A soft notice that
 *   never gates and never advises a reconnect or restart.
 *
 * - `serverVersion` + `outdated`: staleness of the host's installed AIDE
 *   artifacts against the canonical manifest shipped with this npm package.
 *   Soft notification — the pipeline can continue even when artifacts are
 *   stale. Missing `.aide/versions.json` (pre-version-tracking install)
 *   contributes no file keys. `outdated` also carries the key `hooks` when
 *   the Claude Code hooks are missing or differ from what this version
 *   installs (the same check `aide_upgrade` runs), judged even when
 *   `.aide/versions.json` is missing and silent when the check fails.
 *
 * - `behind`: staleness of the running server against the latest published
 *   version, for any launch the project's aide entry uses (global or npx).
 *   The notice names the launch kind, how many published versions behind the
 *   server is and up to three one-line highlights. Soft notice independent of
 *   `outdated`, never a gate; `null` when there is no aide entry, the version
 *   is unknown, the check is offline or fails, or the server is current.
 *
 * - `brain`: precondition state of the host's brain.
 *   Hard gate — the orchestrator must halt and direct the user to run `/aide`
 *   when `brain.status` is anything other than `"ok"`; the inline-recovery
 *   flow detects the broken state and prompts the user to resolve it.
 *
 * - `brainMigration`: soft notice naming the brain config sections whose text
 *   is a known outdated template version and any legacy brain launcher,
 *   forwarded unchanged from provisionBrain (this tool composes nothing).
 *   Never a gate and never a brain status: it does not touch `brain.status`.
 *   `null` when there is nothing to report or the project is cold.
 *
 * - `machineId`: this machine's id, that there is none yet, or that the id file
 *   is unreadable or broken (naming the file and the service's message).
 *   Read-only: it never creates, changes or replaces the id. Never a gate and
 *   independent of every other field.
 *
 * The concerns are structurally independent: none depends on the others,
 * and the orchestrator applies a different policy to each field.
 */
export default async function info(root: string): Promise<InfoResult> {
	// Step 1 — read the server's own package version (sync, always fast).
	const serverVersion = readPackageVersion();

	// Step 1b — the version on disk now (sync, one file read), judged against the running one.
	const onDisk = resolveOnDisk({ running: serverVersion });

	// Steps 2 to 6 — staleness check, behind-npm check, brain-state
	// resolution, brain-migration notice and machine-id read are independent;
	// run them in parallel so none blocks the others. (Each involves at least
	// one async I/O read, so parallel scheduling is a meaningful latency
	// improvement, not just cosmetic.) The notice and id calls never reject,
	// so they are not wrapped.
	const [outdated, behind, brain, brainMigration, machineId] = await Promise.all([
		resolveOutdated(root),
		resolveBehind(root, serverVersion, onDisk?.version ?? null),
		buildBrainState(root),
		readBrainMigrationNotice(root),
		readMachineId(),
	]);

	// Step 7 — compose the independent fields into the unified result.
	return { serverVersion, onDisk, outdated, behind, brain, brainMigration, machineId };
}
