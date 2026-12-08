import { spawn } from "node:child_process";

/**
 * Runs `node <entry> ...args` with the terminal attached, so the child's own lines reach the user,
 * and resolves its exit code. No shell: the entry and the arguments are passed as they are. A
 * child that cannot start, or that ends on a signal without an exit code, resolves 1. Never throws.
 */
export default function runEntry({ entry, args }: { entry: string; args: string[] }): Promise<number> {
	return new Promise((resolve) => {
		const child = spawn(process.execPath, [entry, ...args], { stdio: "inherit", windowsHide: true });
		child.on("error", () => resolve(1));
		child.on("exit", (code) => resolve(code ?? 1));
	});
}
