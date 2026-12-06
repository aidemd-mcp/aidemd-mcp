import isSessionId from "@/util/runtimePaths/shared/isSessionId/index.js";

/**
 * Reads the Claude Code conversation id the server was launched under:
 * `env.CLAUDE_CODE_SESSION_ID` when it is one safe session id, else null. The
 * only read of the variable in the package (brief commitment 20): the server
 * keeps the conversation's first id after a `/clear`, so the id is a fallback
 * identity, never a current one.
 */
export default function readClaudeSessionId({ env }: { env: NodeJS.ProcessEnv }): string | null {
	const text = env.CLAUDE_CODE_SESSION_ID;
	return text !== undefined && isSessionId(text) ? text : null;
}
