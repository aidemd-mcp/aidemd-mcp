import type { ObserverEvent } from "@/types/index.js";
import type { SessionRef } from "@/service/session/types/index.js";
import type { HistoryRow } from "../../types/index.js";
import ALLOW_REASON_LABELS from "../../shared/allowReasonLabels/index.js";
import PHASE_LABELS from "../../shared/phaseLabels/index.js";
import TASK_STATUS_LABELS from "../../shared/taskStatusLabels/index.js";
import baseName from "@/util/baseName/index.js";
import firstLine from "@/util/firstLine/index.js";
import formatDuration from "../formatDuration/index.js";
import describeRef from "./describeRef/index.js";

/** What brought a closed session back, as the `reopened` detail reads it. */
const REOPENED_BY = {
	prompt: "Reopened by a prompt",
	tool_call: "Reopened by a tool call",
	report: "Reopened by a report",
	session_start: "Reopened by a session start",
} as const;

/** One line per holder: its short name, with the full id as recorded in parentheses. */
function describeHolders(holders: SessionRef[]): string {
	return holders
		.map((ref) => `${describeRef({ ref })} (${"sessionId" in ref ? ref.sessionId : ref.claudeSessionId})`)
		.join("\n");
}

/**
 * Describes one event as a single history line, plus the detail the page shows
 * when the row is opened. Module and agent text are shown as recorded.
 * `startedAt` is the `ts` of the matching `phase_started`, used only to turn a
 * `phase_finished` into a duration.
 */
export default function labelEvent({
	event,
	startedAt,
}: {
	event: ObserverEvent;
	startedAt?: string;
}): Pick<HistoryRow, "label" | "detail"> {
	switch (event.kind) {
		case "started":
			return {
				label: "Session opened",
				detail: { text: event.by === "hook" ? "Opened by the session-start hook" : "Opened by aide_orchestration_begin" },
			};
		case "orchestration_began": {
			const lines = [
				event.projectRoot ? `Project root: ${event.projectRoot}` : null,
				event.kanbanTag ? `Kanban tag: ${event.kanbanTag}` : null,
			].filter((line): line is string => line !== null);
			if (lines.length === 0) return { label: "Orchestration began" };
			return { label: "Orchestration began", detail: { text: lines.join("\n") } };
		}
		case "closed": {
			const text =
				event.how === "end_hook" || event.bySessionId === undefined
					? "Closed by its end hook"
					: `Closed from ${describeRef({ ref: { sessionId: event.bySessionId } })} on the user's yes`;
			return { label: "Session closed", detail: { text } };
		}
		case "reopened":
			return { label: "Session reopened", detail: { text: REOPENED_BY[event.by] } };
		case "halted":
			return { label: "Held: another session is open", detail: { text: describeHolders(event.holders) } };
		case "halt_cleared":
			return { label: "Hold lifted", detail: { text: describeHolders(event.holders) } };
		case "cleared":
			return { label: "Conversation cleared (/clear)" };
		case "compacted":
			return { label: "Conversation compacted" };
		case "prompt":
			return { label: `You: "${firstLine({ text: event.text, ellipsis: true })}"`, detail: { text: event.text } };
		case "task": {
			const name = event.title ?? event.slug;
			const detail = { slug: event.slug };
			if (event.action === "begin") return { label: `Began task: ${name}`, detail };
			if (event.action === "plan") return { label: `Planned task: ${name}`, detail };
			if (event.action === "archive") return { label: `Archived task: ${name}`, detail };
			if (event.status === undefined) return { label: `Moved task: ${name}`, detail };
			return { label: `Moved task: ${name} → ${TASK_STATUS_LABELS[event.status]}`, detail };
		}
		case "pipeline_started":
			return { label: `Pipeline ${event.pipeline} started at ${PHASE_LABELS[event.phase]}` };
		case "pipeline_finished":
			return { label: `Pipeline ${event.pipeline} ${event.result}` };
		case "phase_skipped":
			return { label: `${PHASE_LABELS[event.phase]} skipped`, detail: { text: event.reason } };
		case "phase_started":
			return { label: `${PHASE_LABELS[event.phase]} · ${event.agent} · ${event.module}` };
		case "phase_finished": {
			const phase = PHASE_LABELS[event.phase];
			const duration =
				startedAt === undefined ? "" : ` · ${formatDuration(Date.parse(event.ts) - Date.parse(startedAt))}`;
			const result = event.result ? ` · ${event.result}` : "";
			const label = `${phase} done${duration}${result}`;
			if (event.summary === undefined) return { label };
			return { label, detail: { text: event.summary } };
		}
		case "gate_waiting":
			return { label: `Waiting on you: ${baseName(event.file)}`, detail: { file: event.file } };
		case "gate_resolved": {
			const resolution = event.resolution ? ` · ${event.resolution}` : "";
			return { label: `${event.gate} resolved${resolution}`, detail: { file: event.file } };
		}
		case "plan_step_checked": {
			const total = event.total === undefined ? "" : `/${event.total}`;
			return { label: `Build step ${event.step}${total} ✓` };
		}
		case "qa_verdict": {
			if (event.verdict === "passed") return { label: "QA passed" };
			const open = event.open === undefined ? "" : `${event.open} `;
			return { label: `QA: ${open}issues → todo.aide`, detail: { file: `${event.module}/todo.aide` } };
		}
		case "file_written":
			return { label: `${baseName(event.path)} ${event.action}`, detail: { file: event.path } };
		case "commit": {
			const label = `Committed ${event.sha.slice(0, 7)}`;
			if (event.message === undefined) return { label };
			return { label, detail: { text: event.message } };
		}
		case "folder_moved":
			return { label: `Moved ${event.from} → ${event.to}` };
		case "folder_allowed": {
			// The path is an absolute folder outside the project, so it stays as recorded and out of `detail.file`, which the page opens as a project file.
			const lines = [`Path: ${event.path}`];
			if (event.details) lines.push(`Details: ${event.details}`);
			return {
				label: `Folder allowed for reading: ${event.label} (${ALLOW_REASON_LABELS[event.reason]})`,
				detail: { text: lines.join("\n") },
			};
		}
		case "release":
			return { label: `Released ${event.version}` };
		case "error":
			return { label: event.agent ? `${event.agent} failed` : "Error", detail: { text: event.message } };
	}
}
