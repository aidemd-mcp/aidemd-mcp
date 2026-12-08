import type { GlobalPackageStatus } from "@/types/index.js";

/**
 * The install is a setup step the consumer runs before writing the entry, so the
 * step itself tells the agent. Nothing is said when the package is installed;
 * when the check could not run, the entry is held back and no install command is
 * named, since the package may well be installed.
 */
export default function planInstallInstruction(globalPackage: GlobalPackageStatus): string | undefined {
	switch (globalPackage.state) {
		case "installed":
			return undefined;
		case "missing":
			return `The aide server is not installed globally. Run \`${globalPackage.installCommand}\` via Bash before merging this prescription. If the install fails, tell the user and do not merge the entry.`;
		case "unchecked":
			return `Whether the aide server is installed globally could not be checked (${globalPackage.reason}), so this entry may name a command this machine lacks. Do not merge it now: tell the user, and merge it only after a later call reports the package installed.`;
	}
}
