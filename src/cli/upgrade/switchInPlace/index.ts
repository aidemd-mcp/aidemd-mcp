import runEntry from "../runEntry/index.js";

/**
 * Switches the running observer to the newly installed version through the new install's own
 * commands: `observer stop`, and only when that exits 0, `observer start --detach`. Both print
 * their own lines. The stop therefore comes from a CLI at least as new as any running observer,
 * and the start runs the new version's code. Never kills: stop's `--force` is never passed, a stop
 * that did not finish is reported with the way to force it. Returns whether the switch finished.
 */
export default async function switchInPlace({
	entry,
	after,
	write,
	writeError,
}: {
	entry: string;
	after: string;
	write: (line: string) => void;
	writeError: (line: string) => void;
}): Promise<boolean> {
	if ((await runEntry({ entry, args: ["observer", "stop"] })) !== 0) {
		writeError(
			"Observer not switched: it did not stop (see above). Run aidemd-mcp observer stop --force, then aidemd-mcp observer start --detach.",
		);
		return false;
	}

	if ((await runEntry({ entry, args: ["observer", "start", "--detach"] })) !== 0) {
		writeError("Observer not switched: the new version did not start (see above). Run aidemd-mcp observer start to see why.");
		return false;
	}

	write(`Observer switched to version ${after}.`);
	return true;
}
