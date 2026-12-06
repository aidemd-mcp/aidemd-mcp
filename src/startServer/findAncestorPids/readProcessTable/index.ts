import parsePairs from "./parsePairs/index.js";
import readProc from "./readProc/index.js";
import spawnText from "./spawnText/index.js";

/** Longest the whole table read may take before it counts as unavailable. */
const TIMEOUT_MS = 5000;

/** Prints `<ProcessId> <ParentProcessId>` for every process: one table read, not a spawn per level. */
const WINDOWS_SCRIPT =
	'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }';

/**
 * Reads the whole process table once and returns pid -> parent pid, or null on
 * any failure or after 5 000 ms. `win32` asks PowerShell for the CIM process
 * list with no window; `linux` reads `/proc/<pid>/stat`; every other platform
 * runs `ps -A -o pid=,ppid=`. Never rejects.
 */
export default async function readProcessTable({
	platform,
}: {
	platform: NodeJS.Platform;
}): Promise<Map<number, number> | null> {
	if (platform === "linux") return readProcWithin({ timeoutMs: TIMEOUT_MS });
	const spec =
		platform === "win32"
			? { command: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_SCRIPT] }
			: { command: "ps", args: ["-A", "-o", "pid=,ppid="] };
	const text = await spawnText({ ...spec, timeoutMs: TIMEOUT_MS });
	return text === null ? null : parsePairs({ text });
}

/** The `/proc` read cut off after `timeoutMs`; a failed read and a late one both answer null. */
function readProcWithin({ timeoutMs }: { timeoutMs: number }): Promise<Map<number, number> | null> {
	return new Promise((resolve) => {
		const timer = setTimeout(() => resolve(null), timeoutMs);
		readProc().then(
			(table) => {
				clearTimeout(timer);
				resolve(table);
			},
			() => {
				clearTimeout(timer);
				resolve(null);
			},
		);
	});
}
