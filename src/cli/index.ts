import isMainModule from "./isMainModule/index.js";

/**
 * Dispatch a terminal command. `args` is `process.argv.slice(2)`.
 *
 * Commands: init, sync, observer, upgrade, hook, telemetry. Returns true when `args[0]` was a
 * command word and it ran, or was another bare word (an unknown command): that is reported on
 * stderr with the command list and the process exits 1, loading no command and never the MCP
 * server. Returns false only for no command word at all: no argument, or a first argument
 * starting with `-` (the server's own flags, such as `--root <path>`), in which case the caller
 * starts the MCP server.
 *
 * `hook` is the one command called by Claude Code hooks, not by a person: it
 * prints nothing and always exits 0, whatever happened inside. The process
 * exits as soon as the hook settles, so a keep-alive socket left by its ping
 * can never hold the process open.
 *
 * Each table entry lazy-loads only its own module with a dynamic import, so
 * running one command never loads another command or the MCP server. This
 * file must not import any command, the MCP SDK, `@/tools` or `@/service`
 * statically.
 *
 * When this file is the main script it runs the intent-tree explorer instead
 * of dispatching: launchers installed before the explorer moved to `cli/tree`
 * run `node <pkg>/dist/cli/index.js [root]`, and a project keeps such a launcher
 * until the user accepts `aide_upgrade`'s `methodology-docs` category, which
 * writes `.aide/bin/aide-tree.mjs`; installs never overwrite it. New launchers
 * point at `cli/tree/index.js` directly. When imported, only `runCli` is
 * exported.
 */
export default async function runCli(args: string[]): Promise<boolean> {
	// Lookup table: command name -> loader that imports and runs that command only
	const COMMANDS: Record<"init" | "sync" | "observer" | "upgrade" | "hook" | "telemetry", () => Promise<void>> = {
		init: async () => {
			await (await import("./init/index.js")).runInitCli();
		},
		sync: async () => {
			await (await import("./launchSync/index.js")).default();
		},
		observer: async () => {
			const code = await (await import("./observer/index.js")).default({
				args: args.slice(1),
				projectRoot: process.cwd(),
			});
			process.exit(code);
		},
		upgrade: async () => {
			const code = await (await import("./upgrade/index.js")).default({ args: args.slice(1) });
			process.exit(code);
		},
		telemetry: async () => {
			const code = await (await import("./telemetry/index.js")).default({ args: args.slice(1) });
			process.exit(code);
		},
		hook: async () => {
			try {
				await (await import("./hook/index.js")).default();
			} finally {
				process.exit(0);
			}
		},
	};

	// No command word (no args, or a flag such as --root first): the caller starts the server
	const name = args[0];
	if (name === undefined || name.startsWith("-")) return false;

	// Any other word that is not a command is reported, never swallowed by the server
	if (!Object.hasOwn(COMMANDS, name)) {
		process.stderr.write(`Unknown command "${name}". Commands: init, sync, observer, upgrade, telemetry.\n`);
		process.exit(1);
		// Unreachable in a real process; a stubbed exit (tests) falls through to the same answer: handled.
		return true;
	}

	// Run the one matching command
	await COMMANDS[name as keyof typeof COMMANDS]();
	return true;
}

// Old launchers run this file as the main script: the explorer runs itself on
// load and reads the project root from process.argv[2], where they put it
if (isMainModule({ moduleUrl: import.meta.url, entryPath: process.argv[1] })) {
	await import("./tree/index.js");
}
