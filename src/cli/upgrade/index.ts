import findRunningObserver from "@/observer/findRunningObserver/index.js";
import aidePackage from "@/service/install/shared/aidePackage/index.js";
import resolveGlobalInstall from "@/service/install/shared/resolveGlobalInstall/index.js";
import installGlobalPackage from "../shared/installGlobalPackage/index.js";
import formatUsage from "./formatUsage/index.js";
import parseArgs from "./parseArgs/index.js";
import readInstalledVersion from "./readInstalledVersion/index.js";
import switchInPlace from "./switchInPlace/index.js";

const EXIT_OK = 0;
const EXIT_FAILED = 1;
const EXIT_USAGE = 2;

/**
 * The `upgrade` command: installs the aide package globally (the latest, or `--to <version>`)
 * whatever the observer is doing, reads the installed version back from npm and reports it or why
 * the install failed. Recipe: parse (help and invalid input exit 2); settle the global install
 * (`unchecked` stops before installing, 1); choose the plain or `--force` install command exactly
 * as `init` does; read the version before; run the install with npm's output on the terminal (a
 * failure exits 1 and touches nothing else); read the version after (a failed read, or a version
 * other than the requested one, exits 1); print the success line. Only then is the observer read,
 * with `findRunningObserver` (read-only): without `--in-place` an observer on another version than
 * the one just installed gets a warning naming the manual switch; with `--in-place` and one running, the new
 * install's own commands stop it and start the new version detached; with none running nothing is
 * started or stopped. Exits 0 installed (and switched), 1 not installed, not verified or not switched. The
 * version is read back from npm because `latest` names none and npm may install something else.
 * Never prompts, never reads or writes a project file, never touches the observer before a
 * verified install and never calls `process.exit`; the dispatcher owns the exit.
 */
export default async function runUpgrade({
	args,
	write = (line: string) => process.stdout.write(`${line}\n`),
	writeError = (line: string) => process.stderr.write(`${line}\n`),
}: {
	args: string[];
	write?: (line: string) => void;
	writeError?: (line: string) => void;
}): Promise<number> {
	// 1. Parse the arguments.
	const parsed = parseArgs(args);
	if (parsed.kind === "help") {
		process.stdout.write(formatUsage());
		return EXIT_USAGE;
	}
	if (parsed.kind === "invalid") {
		process.stderr.write(`Error: ${parsed.message}\n${formatUsage()}`);
		return EXIT_USAGE;
	}

	// 2. Settle the global install; a check that could not run installs nothing.
	const globalInstall = await resolveGlobalInstall();
	if (globalInstall.state === "unchecked") {
		writeError(
			`Whether ${aidePackage.name} is installed globally could not be checked (${globalInstall.reason}). Nothing was installed. Make sure npm root -g works in this terminal, then run upgrade again.`,
		);
		return EXIT_FAILED;
	}

	// 3. Choose the install command; a former package owning the command needs --force.
	const formerName = globalInstall.state === "missing" ? globalInstall.formerName : undefined;
	const base = formerName === undefined ? aidePackage.installCommand : aidePackage.forceInstallCommand;
	const command = `${base}@${parsed.target}`;

	// 4. Install with npm's output on the terminal; a failure leaves everything as it was.
	const before = await readInstalledVersion();
	if (formerName !== undefined) {
		write(
			`${formerName} still owns the ${aidePackage.command} command, so this installs with --force and leaves ${formerName} installed.`,
		);
	}
	write(`Installing: ${command}`);
	if (!(await installGlobalPackage(command))) {
		writeError(
			`${command} failed, so ${aidePackage.name} was not upgraded; npm's output above says why. The observer and every project were left as they were.`,
		);
		return EXIT_FAILED;
	}

	// 5. Read the installed version back: `latest` names none, and npm may install something else.
	const after = await readInstalledVersion();
	if (after.error) {
		writeError(
			`${command} finished, but the installed version could not be read (${after.error.message}). Run npm ls -g ${aidePackage.name} to check it.`,
		);
		return EXIT_FAILED;
	}
	if (parsed.target !== "latest" && after.data !== parsed.target) {
		writeError(`npm installed ${aidePackage.name}@${after.data}, not the requested ${parsed.target}.`);
		return EXIT_FAILED;
	}

	// 6. Report the install.
	if (before.data === undefined) write(`Installed ${aidePackage.name}@${after.data} globally.`);
	else if (before.data === after.data) write(`Installed ${aidePackage.name}@${after.data} globally (it was already installed).`);
	else write(`Installed ${aidePackage.name}@${after.data} globally (was ${before.data}).`);

	// 7. Read the observer once. Without --in-place another version only gets a warning.
	const running = await findRunningObserver();
	if (!parsed.inPlace) {
		if (running !== null && running.version !== after.data) {
			write(
				`The observer at ${running.address} still runs version ${running.version}. Run aidemd-mcp observer stop, then aidemd-mcp observer start to switch it to ${after.data}.`,
			);
		}
		return EXIT_OK;
	}

	// 8. --in-place: only a running observer is switched, by the new install's own commands.
	if (running === null) return EXIT_OK;
	const fresh = await resolveGlobalInstall();
	if (fresh.state !== "installed") {
		const reason = fresh.state === "unchecked" ? fresh.reason : "the global install was not found";
		writeError(`Observer not switched: the new install's command could not be found (${reason}).`);
		return EXIT_FAILED;
	}
	const switched = await switchInPlace({ entry: fresh.entry, after: after.data, write, writeError });
	return switched ? EXIT_OK : EXIT_FAILED;
}
