/**
 * Reads the Claude process id the hook runs under: `env.CLAUDE_PID` as a positive
 * safe integer written in digits only, else null. The only read of `CLAUDE_PID` in
 * the package: the id stays the same across `/clear` and differs between windows, so
 * the hook stores it on presence and joins a `/clear` to its conversation by it
 * (brief commitments #33, #47).
 */
export default function readClaudePid({ env }: { env: NodeJS.ProcessEnv }): number | null {
	const text = env.CLAUDE_PID;
	if (text === undefined || !/^\d+$/.test(text)) return null;
	const pid = Number(text);
	return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}
