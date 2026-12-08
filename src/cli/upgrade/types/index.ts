/**
 * The typed request `parseArgs` produces from the arguments after `upgrade`: a run (`target` is
 * `"latest"` or an exact version; `inPlace` also switches the observer), help, or invalid input
 * naming the offender.
 */
export type UpgradeArgs =
	| { kind: "run"; target: string; inPlace: boolean }
	| { kind: "help" }
	| { kind: "invalid"; message: string };

/** Why the installed version could not be read from npm: npm could not run, timed out, lists no such package, or printed something unreadable. */
export type ReadVersionCode = "npm-unavailable" | "timed-out" | "not-installed" | "unreadable";
