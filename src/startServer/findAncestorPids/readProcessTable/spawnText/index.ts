import { spawn } from "node:child_process";

/**
 * Runs `command` with no window and no stdin or stderr and returns what it
 * wrote to stdout. Returns null when it cannot be started, exits non-zero, or
 * has not finished after `timeoutMs` (the child is then killed). The null is
 * the contract: a caller that cannot use the answer has no use for the reason.
 */
export default function spawnText({
	command,
	args,
	timeoutMs,
}: {
	command: string;
	args: string[];
	timeoutMs: number;
}): Promise<string | null> {
	return new Promise((resolve) => {
		const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
		let out = "";
		let settled = false;
		const finish = (value: string | null) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			resolve(value);
		};
		const timer = setTimeout(() => {
			child.kill();
			finish(null);
		}, timeoutMs);
		child.stdout?.setEncoding("utf8");
		child.stdout?.on("data", (chunk: string) => {
			out += chunk;
		});
		child.on("error", () => finish(null));
		child.on("close", (code) => finish(code === 0 ? out : null));
	});
}
