import { z } from "zod";
import {
	LABEL_MAX,
	PATH_MAX,
	PROMPT_MAX,
	TEXT_MAX,
} from "@/service/session/records/shared/limits/index.js";
import type { AllowReason } from "@/types/readAccess/index.js";
import { SESSION_ID_PATTERN } from "@/util/runtimePaths/shared/isSessionId/index.js";

/**
 * The one event schema of the observer feature: the recorder validates agent
 * input with `inputSchema`, and the reader and the observer's post endpoint
 * validate stored and posted events with `schema`. Both unions are built from
 * the same per-kind field shapes, so they can never drift. This file is a
 * contract, not an operation, so it has named exports and no default export
 * (src/service/observer/brief.aide commitments #4, #6, #15, #16, #68).
 *
 * Version 2 adds pipelines (commitment #68): three new kinds and a `pipeline`
 * on six existing ones. Recorded lines of version 1 are history, not
 * corruption: `schema` still reads them, so a v1 `phase_started` without a
 * `pipeline` is valid, a v2 one is not, and the three new kinds exist only in
 * v2. New events are always stamped with `SCHEMA_VERSION`.
 *
 * A new kind does not bump the version: an older reader skips a kind it does
 * not know on its own, and every other line must stay readable to it. Only a
 * changed shape of an existing kind bumps `SCHEMA_VERSION`; the one exception
 * is the task kind's rename, explained at `SCHEMA_VERSION` (brief commitment 7).
 * `folder_moved` is
 * such a kind, and it is stored only: a finished move records it through
 * `movedInputSchema`, and `inputSchema` never accepts it. `folder_allowed` is
 * stored only the same way, a new kind with no version bump: a kept folder
 * allow records it through `allowedInputSchema`, and `inputSchema` never
 * accepts it. The guard's eight
 * stored-only kinds (`orchestration_began`, `started`, `closed`, `reopened`,
 * `halted`, `halt_cleared`, `cleared`, `compacted`) are such kinds too, with no
 * bump (brief commitment 13). `session_started` is no kind any more: an old
 * log's line of it is an unknown kind and is skipped alone (commitment 46).
 *
 * The field length limits (`LABEL_MAX`, `PATH_MAX`, `TEXT_MAX`, `PROMPT_MAX`)
 * live in `../limits`, which imports no zod, so the contracts the hook reaches
 * can use them without loading this file.
 */

/**
 * Version stamped on every new event; bump when the stored shape changes. The
 * task kind's rename (`picked` / `moved` with a `column` became `begin` /
 * `plan` / `move` / `archive` with a `status`) is the one exception and does
 * not bump it: an envelope at 3 would fail the `v` literal in both directions
 * and hide whole sessions, while at 2 an older reader skips only the new-action
 * task lines and this reader skips only the old ones, each alone, like any line
 * it does not know. Old task lines are never converted and the log is never
 * rewritten.
 */
export const SCHEMA_VERSION = 2;

/** The actions a task report names: taking a task up, writing its plan, moving it, archiving it. */
export const TASK_ACTIONS = ["begin", "plan", "move", "archive"] as const;

/** The places a task move can name, in board order. */
export const TASK_STATUSES = ["backlog", "todo", "in-progress", "in-review", "done", "archived"] as const;

/** One action of a task report. */
export type TaskAction = (typeof TASK_ACTIONS)[number];

/** One status a task move names. */
export type TaskStatus = (typeof TASK_STATUSES)[number];

const label = z.string().min(1).max(LABEL_MAX);
const path = z.string().min(1).max(PATH_MAX);
const text = z.string().min(1).max(TEXT_MAX);

/** The closed list of pipeline phases (brief commitments #16, #27). */
const phase = z.enum([
	"spec",
	"research",
	"synthesize",
	"structure",
	"plan",
	"build",
	"qa",
	"fix",
	"align",
	"refactor",
	"cleanup",
]);

/** One safe file-name segment: the session-id rule of the envelope, used for every id field. */
const safeId = z.string().regex(SESSION_ID_PATTERN);

/** Names one session: a log id, or the conversation id of one that has presence and no log. */
const sessionRef = z.union([
	z.object({ sessionId: safeId }).strict(),
	z.object({ claudeSessionId: safeId }).strict(),
]);

/** What the agent sends: `kind` plus that kind's fields. */
const prompt = {
	kind: z.literal("prompt"),
	text: z.string().min(1).max(PROMPT_MAX),
};
const task = {
	kind: z.literal("task"),
	slug: label,
	title: label.optional(),
	action: z.enum(TASK_ACTIONS),
	status: z.enum(TASK_STATUSES).optional(),
};
const pipelineStarted = {
	kind: z.literal("pipeline_started"),
	pipeline: label,
	phase,
};
const pipelineFinished = {
	kind: z.literal("pipeline_finished"),
	pipeline: label,
	result: z.enum(["completed", "abandoned"]),
};
const phaseSkipped = {
	kind: z.literal("phase_skipped"),
	pipeline: label,
	phase,
	reason: label,
};
const phaseStarted = {
	kind: z.literal("phase_started"),
	pipeline: label,
	phase,
	agent: label,
	module: label,
};
const phaseFinished = {
	kind: z.literal("phase_finished"),
	pipeline: label,
	phase,
	agent: label,
	module: label,
	result: label.optional(),
	summary: text.optional(),
};
const gateWaiting = {
	kind: z.literal("gate_waiting"),
	pipeline: label,
	gate: label,
	file: path,
};
const gateResolved = {
	kind: z.literal("gate_resolved"),
	pipeline: label,
	gate: label,
	file: path,
	resolution: label.optional(),
};
const planStepChecked = {
	kind: z.literal("plan_step_checked"),
	pipeline: label,
	module: label,
	step: z.string().min(1).max(32),
	total: z.number().int().min(1).optional(),
};
const qaVerdict = {
	kind: z.literal("qa_verdict"),
	pipeline: label,
	module: label,
	verdict: z.enum(["passed", "issues"]),
	open: z.number().int().min(0).optional(),
};
const fileWritten = {
	kind: z.literal("file_written"),
	path,
	action: z.enum(["created", "updated"]),
};
const commit = {
	kind: z.literal("commit"),
	sha: z.string().regex(/^[0-9a-f]{7,40}$/),
	message: text.optional(),
};
const release = {
	kind: z.literal("release"),
	version: label,
};
const error = {
	kind: z.literal("error"),
	message: text,
	agent: label.optional(),
	module: label.optional(),
};

const folderMoved = {
	kind: z.literal("folder_moved"),
	from: path,
	to: path,
};

/** The reasons a folder allow can name; compile-checked both ways against `AllowReason`. */
const ALLOW_REASONS = ["system-root", "system-component", "contract", "user-request"] as const satisfies readonly AllowReason[];

/** Fails to compile when `AllowReason` has a member `ALLOW_REASONS` lacks (never otherwise). */
type MissingAllowReason = Exclude<AllowReason, (typeof ALLOW_REASONS)[number]>;
const ALLOW_REASONS_COVER_ALLOW_REASON: [MissingAllowReason] extends [never] ? true : never = true;
void ALLOW_REASONS_COVER_ALLOW_REASON;

const folderAllowed = {
	kind: z.literal("folder_allowed"),
	path,
	label,
	reason: z.enum(ALLOW_REASONS),
	// Empty is allowed: the record keeps details exactly as the allow gave them.
	details: z.string().max(TEXT_MAX).optional(),
};

/**
 * The stored-only kinds the session guard writes (brief commitments 31, 45):
 * `orchestration_began` (only the records `begin` operation writes it, with
 * exactly the fields the agent reported; no brain folder) and the status,
 * hold, clear and compaction lines. None is accepted from the agent's intake.
 */
const orchestrationBegan = {
	kind: z.literal("orchestration_began"),
	projectRoot: path.optional(),
	kanbanTag: label.optional(),
};
const started = {
	kind: z.literal("started"),
	by: z.enum(["hook", "server"]),
	claudeSessionId: safeId.optional(),
};
const closed = {
	kind: z.literal("closed"),
	how: z.enum(["end_hook", "other_session"]),
	bySessionId: safeId.optional(),
};
const reopened = {
	kind: z.literal("reopened"),
	by: z.enum(["prompt", "tool_call", "report", "session_start"]),
};
const halted = {
	kind: z.literal("halted"),
	holders: z.array(sessionRef).min(1),
};
const haltCleared = {
	kind: z.literal("halt_cleared"),
	holders: z.array(sessionRef).min(1),
};
const cleared = {
	kind: z.literal("cleared"),
	fromClaudeSessionId: safeId,
	toClaudeSessionId: safeId,
};
const compacted = {
	kind: z.literal("compacted"),
};

/** What `aide_orchestration_begin` sends: the two reported fields, nothing else. */
export const beginInputSchema = z
	.object({
		projectRoot: orchestrationBegan.projectRoot,
		kanbanTag: orchestrationBegan.kanbanTag,
	})
	.strict();

/**
 * The stored form of a kind that gained `pipeline` in v2: the field is
 * optional in the object so a v1 line still parses, and the refinement on
 * `schema` requires it from v2 on.
 */
function stored<T extends { pipeline: typeof label }>(
	shape: T,
): Omit<T, "pipeline"> & { pipeline: z.ZodOptional<typeof label> } {
	return { ...shape, pipeline: label.optional() };
}

/** The kinds whose stored form needs `pipeline` from v2 on. */
const PIPELINE_REQUIRED_KINDS: ReadonlySet<string> = new Set([
	"phase_started",
	"phase_finished",
	"gate_waiting",
	"gate_resolved",
	"plan_step_checked",
	"qa_verdict",
]);

/** The kinds that exist only from v2 on. */
const V2_ONLY_KINDS: ReadonlySet<string> = new Set([
	"pipeline_started",
	"pipeline_finished",
	"phase_skipped",
	"folder_moved",
	"folder_allowed",
	"orchestration_began",
	"started",
	"closed",
	"reopened",
	"halted",
	"halt_cleared",
	"cleared",
	"compacted",
]);

/** Server-stamped fields the agent never supplies (brief commitment #15). */
const envelope = {
	v: z.union([z.literal(1), z.literal(2)]),
	// zod 3's default date-time, seconds optional, which zod 4's default no longer accepts; the hook's `isIsoDateTime` checks the same rule.
	ts: z.union([z.iso.datetime(), z.iso.datetime({ precision: -1 })], { error: "Invalid ISO datetime" }),
	sessionId: z.string().regex(SESSION_ID_PATTERN),
	seq: z.number().int().min(1),
	pid: z.number().int().min(1),
};

/** A task move must name where the task went. */
function movesWithStatus(event: { action: TaskAction; status?: TaskStatus }): boolean {
	return event.action !== "move" || event.status !== undefined;
}

/** Only a task move carries a status. */
function statusOnlyOnMove(event: { action: TaskAction; status?: TaskStatus }): boolean {
	return event.action === "move" || event.status === undefined;
}

/** Agent-supplied input: one strict object per kind, no envelope field accepted. */
export const inputSchema = z.discriminatedUnion("kind", [
	z.object(prompt).strict(),
	z
		.object(task)
		.strict()
		.refine(movesWithStatus, { message: "a task move must name its status" })
		.refine(statusOnlyOnMove, { message: "only a task move names a status" }),
	z.object(pipelineStarted).strict(),
	z.object(pipelineFinished).strict(),
	z.object(phaseSkipped).strict(),
	z.object(phaseStarted).strict(),
	z.object(phaseFinished).strict(),
	z.object(gateWaiting).strict(),
	z.object(gateResolved).strict(),
	z.object(planStepChecked).strict(),
	z.object(qaVerdict).strict(),
	z.object(fileWritten).strict(),
	z.object(commit).strict(),
	z.object(release).strict(),
	z.object(error).strict(),
]);

/**
 * What a finished move records: `folder_moved` with project-relative POSIX
 * folders. Only the move operation builds one; an agent's report of it is
 * refused before it reaches this schema.
 */
export const movedInputSchema = z.object(folderMoved).strict();

/**
 * What a kept folder allow records: `folder_allowed` with the real folder
 * path, its label, the reason and the details when given. Only the allow
 * recorder builds one; an agent's report of it is refused before any schema.
 */
export const allowedInputSchema = z.object(folderAllowed).strict();

/**
 * A stored or posted event: the envelope plus the same per-kind shapes. The
 * two refinements carry the version rules: a v2 event of the six pipeline
 * kinds must name its pipeline, and a v1 event cannot be one of the three
 * kinds that arrived in v2.
 */
export const schema = z
	.discriminatedUnion("kind", [
		z.object({ ...envelope, ...prompt }).strict(),
		z
			.object({ ...envelope, ...task })
			.strict()
			.refine(movesWithStatus, { message: "a task move must name its status" })
			.refine(statusOnlyOnMove, { message: "only a task move names a status" }),
		z.object({ ...envelope, ...pipelineStarted }).strict(),
		z.object({ ...envelope, ...pipelineFinished }).strict(),
		z.object({ ...envelope, ...phaseSkipped }).strict(),
		z.object({ ...envelope, ...stored(phaseStarted) }).strict(),
		z.object({ ...envelope, ...stored(phaseFinished) }).strict(),
		z.object({ ...envelope, ...stored(gateWaiting) }).strict(),
		z.object({ ...envelope, ...stored(gateResolved) }).strict(),
		z.object({ ...envelope, ...stored(planStepChecked) }).strict(),
		z.object({ ...envelope, ...stored(qaVerdict) }).strict(),
		z.object({ ...envelope, ...fileWritten }).strict(),
		z.object({ ...envelope, ...commit }).strict(),
		z.object({ ...envelope, ...release }).strict(),
		z.object({ ...envelope, ...error }).strict(),
		z.object({ ...envelope, ...folderMoved }).strict(),
		z.object({ ...envelope, ...folderAllowed }).strict(),
		z.object({ ...envelope, ...orchestrationBegan }).strict(),
		z.object({ ...envelope, ...started }).strict(),
		z.object({ ...envelope, ...closed }).strict(),
		z.object({ ...envelope, ...reopened }).strict(),
		z.object({ ...envelope, ...halted }).strict(),
		z.object({ ...envelope, ...haltCleared }).strict(),
		z.object({ ...envelope, ...cleared }).strict(),
		z.object({ ...envelope, ...compacted }).strict(),
	])
	.refine(
		(event) =>
			!(
				event.v === 2 &&
				PIPELINE_REQUIRED_KINDS.has(event.kind) &&
				!("pipeline" in event && event.pipeline)
			),
		{ message: "a v2 event of this kind must name its pipeline" },
	)
	.refine((event) => !(event.v === 1 && V2_ONLY_KINDS.has(event.kind)), {
		message: "this kind does not exist in schema v1",
	})
	.refine(
		(event) =>
			event.kind !== "closed" || (event.how === "other_session") === (event.bySessionId !== undefined),
		{ message: "a closed line names bySessionId exactly when how is other_session" },
	);

/** What the agent sends to record one event. */
export type ObserverEventInput = z.infer<typeof inputSchema>;

/** What a finished move records, before the server stamps it. */
export type MovedEventInput = z.infer<typeof movedInputSchema>;

/** What a kept folder allow records, before the server stamps it. */
export type AllowedEventInput = z.infer<typeof allowedInputSchema>;

/** One stored event: the server-stamped envelope plus the kind's fields. */
export type ObserverEvent = z.infer<typeof schema>;

/** The `folder_allowed` event exactly as recorded. */
export type FolderAllowedEvent = Extract<ObserverEvent, { kind: "folder_allowed" }>;

/** What `aide_orchestration_begin` sends, before the server stores it as `orchestration_began`. */
export type BeginInput = z.infer<typeof beginInputSchema>;

/** The `orchestration_began` event exactly as recorded: the project details the agent reported. */
export type OrchestrationBeganEvent = Extract<ObserverEvent, { kind: "orchestration_began" }>;

/** A status line of a session's log: `started`, `closed` or `reopened`. */
export type StatusLine = Extract<ObserverEvent, { kind: "started" | "closed" | "reopened" }>;

/** A hold line of a session's log: `halted` or `halt_cleared`. */
export type HoldLine = Extract<ObserverEvent, { kind: "halted" | "halt_cleared" }>;

/** The `cleared` event exactly as recorded: a `/clear` joined to this log. */
export type ClearedEvent = Extract<ObserverEvent, { kind: "cleared" }>;

/** The `compacted` event exactly as recorded. */
export type CompactedEvent = Extract<ObserverEvent, { kind: "compacted" }>;
