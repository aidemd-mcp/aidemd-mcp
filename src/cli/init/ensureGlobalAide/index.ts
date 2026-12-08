import { join } from "node:path";
import type { GlobalInstall, ReadGlobalInstall } from "@/types/index.js";
import wireMcp from "@/service/install/wireMcp/index.js";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import inspectGlobalRoot from "@/service/install/shared/inspectGlobalRoot/index.js";
import installGlobalPackage from "../../shared/installGlobalPackage/index.js";

/**
 * Installs the aide server globally when init is about to create the `aide`
 * entry and the package is missing, so the bare-command entry it writes can
 * start. Runs before anything else is written: a failed install throws and the
 * project is left exactly as it was.
 *
 * Skips the install, silently, when the entry already exists (init never touches
 * an existing entry; upgrade owns switching it), when `.mcp.json` is malformed
 * (`writeMcpEntry` aborts on it later, so installing first would be wasted), or
 * when the package is already installed.
 *
 * The run asks npm at most once: the answer comes from `readGlobalInstall`, the
 * run's shared reader, which `wireMcp` has already resolved by the time this reads
 * it. When that answer is `unchecked` (npm missing, timed out, or no folder) it
 * throws before announcing or running any install, since writing the entry could
 * name a package that is not installed and a blind install could fail on a former
 * package's bin. Running the installer is the consent to the global install: no
 * prompt, no flag, no terminal check. When a former package is installed and the
 * current one is not, it throws the refusal before announcing or running any
 * install. After its own successful install it re-reads the global folder the
 * answer carried (no second npm call).
 *
 * @param cwd - Project root holding `.mcp.json`.
 * @param write - Line-writer for the "Installing …" notice.
 * @param readGlobalInstall - The run's shared global-install reader.
 * @returns The global-install answer that holds after the install this ran, or
 *   `null` when it ran none (nothing was read or the package was already installed).
 * @throws Error when the check could not run, a former package is in the way, or
 *   the install command fails.
 */
export default async function ensureGlobalAide({
	cwd,
	write,
	readGlobalInstall,
}: {
	cwd: string;
	write: (line: string) => void;
	readGlobalInstall: ReadGlobalInstall;
}): Promise<GlobalInstall | null> {
	const step = await wireMcp({ mcpConfigPath: join(cwd, ".mcp.json"), readGlobalInstall });
	if (step.status === "exists") return null;
	if (step.configMalformed) return null;

	const globalInstall = await readGlobalInstall();
	if (globalInstall.state === "installed") return null;

	const { name, command, installCommand, forceInstallCommand } = aidePackage;
	if (globalInstall.state === "unchecked") {
		throw new Error(
			`Whether ${name} is installed globally could not be checked (${globalInstall.reason}). Nothing was written. Make sure \`npm root -g\` works in this terminal, then run init again.`,
		);
	}

	if (globalInstall.formerName !== undefined) {
		throw new Error(
			`You still have ${globalInstall.formerName} installed globally. It owns the ${command} command, so npm would refuse to install ${name}. Nothing was written. Run \`${forceInstallCommand}\` (this keeps ${globalInstall.formerName} installed, so other projects keep working), then run init again.`,
		);
	}

	write(`Installing ${name} globally: ${installCommand}`);
	if (await installGlobalPackage(installCommand)) return inspectGlobalRoot({ root: globalInstall.root });

	throw new Error(
		`${installCommand} failed, so ${name} is not installed globally. Nothing was written. Fix the install (for example, npm permissions or network) and run init again.`,
	);
}
