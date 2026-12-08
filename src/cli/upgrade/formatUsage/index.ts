import aidePackage from "@/service/install/shared/aidePackage/index.js";

/**
 * The usage block `upgrade --help` prints and a bad argument list is followed by. Built from the
 * package constants so the command and package names match the other commands' help.
 */
export default function formatUsage(): string {
	const command = aidePackage.command;
	return (
		`Usage: ${command} upgrade [--to <version>] [--in-place]\n\n` +
		`Installs that version of ${aidePackage.name} globally (the latest without --to) and reports the\n` +
		"version installed. A running observer keeps its old version until\n" +
		`${command} observer stop, then ${command} observer start; or use --in-place to have this\n` +
		"command do both after a successful install.\n\n" +
		"Exit codes: 0 installed (and switched), 1 not installed, not verified or not switched, 2 usage.\n"
	);
}
