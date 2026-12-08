import type { Readable } from "node:stream";
import resolve from "@/util/runtimePaths/resolve/index.js";
import touchPresence from "@/service/session/records/touchPresence/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import readStdin from "./readStdin/index.js";
import parseHookInput from "./parseHookInput/index.js";
import resolveHookRoot from "./resolveHookRoot/index.js";
import mapHookEvent from "./mapHookEvent/index.js";
import findLinkedSession from "./findLinkedSession/index.js";
import readClaudePid from "./readClaudePid/index.js";
import runStatusStep from "./runStatusStep/index.js";
import launchObserver from "../shared/launchObserver/index.js";

const STDIN_LIMIT_BYTES = 8 * 1024 * 1024;
const DEADLINE_MS = 1000;

/**
 * Handles one Claude Code hook call (`aidemd-mcp hook`): reads the hook input
 * from stdin, maps it to the session's presence (working, waiting, ended),
 * links the Claude session to its session log when the input is an
 * `aide_orchestration_begin` or `aide_session_event` reply, and hands it to `touchPresence`, which writes
 * presence first and then pings a running observer (brief commitments #78,
 * #87, #89, #90, #92). Between the presence write and the ping, `touchPresence`
 * runs the conversation-log step the mapping names (open, join a /clear by
 * `CLAUDE_PID`, note a compaction, close, reopen) through `runStatusStep`
 * (commitments #22, #33, #34, #38, #47), so an open page finds the line. When
 * the ping was attempted and no observer answered it, it launches the observer
 * page in the background through `launchObserver` (commitment #24).
 *
 * Contract: never throws, starts the observer only as that detached, unawaited
 * launch when its ping proves the page down, never closes any
 * conversation but its own, and settles within 1 000 ms whatever stdin does
 * (the deadline sits below SessionEnd's 1.5 s default, so the closing line is
 * written or abandoned before Claude Code kills the process). It writes nothing to stdout
 * or stderr: on SessionStart and UserPromptSubmit a hook's stdout becomes
 * model context, and a failing hook must never disturb the host.
 */
export default async function hook({
	stdin = process.stdin,
	env = process.env,
	now = () => new Date(),
}: {
	stdin?: Readable;
	env?: NodeJS.ProcessEnv;
	now?: () => Date;
} = {}): Promise<void> {
	let timer: NodeJS.Timeout | undefined;
	const deadline = new Promise<void>((resolve) => {
		timer = setTimeout(resolve, DEADLINE_MS);
		timer.unref();
	});

	try {
		await Promise.race([record({ stdin, env, now }), deadline]);
	} catch {
		// A hook must never fail the host; the swallow is the contract.
	} finally {
		clearTimeout(timer);
	}
}

/** The work the deadline races: read, parse, map, touch presence, then run the status step the mapping names; any null step ends it quietly. A refreshed ping that no observer answered launches the page, whatever the event (Stop's included). */
async function record({
	stdin,
	env,
	now,
}: {
	stdin: Readable;
	env: NodeJS.ProcessEnv;
	now: () => Date;
}): Promise<void> {
	const text = await readStdin({ stream: stdin, limit: STDIN_LIMIT_BYTES });
	if (text === null) return;

	const input = parseHookInput(text);
	if (input === null) return;

	const projectRoot = resolveHookRoot({ env, cwd: input.cwd });
	if (projectRoot === null) return;

	const mapping = mapHookEvent(input);
	if (mapping === null) return;

	const claudePid = readClaudePid({ env });
	const { projectKey } = resolve({ projectRoot });
	const { session_id: claudeSessionId } = input;

	// A SessionStart that opens carries the conversation's log link into presence; a clear gets its link from joinClear.
	const linkSessionId =
		findLinkedSession(input) ??
		(mapping.statusStep === "open" ? await resolveLogId({ projectKey, claudeSessionId }) : undefined);

	// Presence first, so it survives anything the status step does after it; the status line lands
	// before the ping, so a page the ping reaches already finds it. When touchPresence fails before
	// its write the step never ran inside it, so it runs here.
	let statusStepRan = false;
	const runStep = async (): Promise<void> => {
		statusStepRan = true;
		await runStatusStep({ projectKey, claudeSessionId, claudePid, step: mapping.statusStep });
	};
	const touched = await touchPresence(
		{
			projectRoot,
			claudeSessionId,
			hookEvent: mapping.hookEvent,
			state: mapping.state,
			at: now().toISOString(),
			transcriptPath: input.transcript_path,
			linkSessionId,
			claudePid: claudePid ?? undefined,
		},
		{ beforePing: runStep },
	);
	if (!statusStepRan) await runStep();

	// The ping is the page's liveness check: attempted and unanswered means no observer is running.
	if (touched.pinged && !touched.delivered) launchObserver({ entryScript: process.argv[1] });
}
