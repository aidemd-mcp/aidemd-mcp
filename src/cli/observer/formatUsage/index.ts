import aidePackage from "@/service/install/shared/aidePackage/index.js";

/**
 * The usage block for the `observer` group: the three actions and one sentence each. Printed on
 * stderr with exit 2 when no action was named. Built from the package constants so the command
 * name matches the other commands' help.
 */
export default function formatUsage(): string {
	const command = aidePackage.command;
	return (
		`Usage: ${command} observer start [--detach] [--port <n>]\n` +
		`       ${command} observer stop [--force]\n` +
		`       ${command} observer scan\n\n` +
		"start serves the observer page in this terminal, or in the background with --detach, and prints its link.\n" +
		"stop asks the running observer to shut down; --force ends one that will not.\n" +
		"scan reports what holds each port on the list.\n"
	);
}
