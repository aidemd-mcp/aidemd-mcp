import type { Agent, PingV2, RefusalReason } from "@aidemd-mcp/telemetry-contract";
import type { ObserverEvent } from "@/types/index.js";
import type { ToolName } from "@/util/toolNames/index.js";

/** Why the setting is off: a human turned it off, an env switch seen by an AIDEMD process forced it off, or the setting file existed but could not be read. */
export type DisabledBy = "user" | "do-not-track" | "aidemd-disabled" | "unreadable";

/** The per-user telemetry setting persisted in `telemetry.json` (schema version 1). */
export type TelemetrySetting = {
	version: 1;
	noticeShownAt: string | null;
	enabled: boolean;
	enabledSince: string | null;
	disabledBy: DisabledBy | null;
	installId: string | null;
	lastHandledDay: string | null;
};

/** The row of the send-decision table that decided the answer, named so status can explain itself. */
export type DecidedBy =
	| "do-not-track"
	| "aidemd-disabled"
	| "ci"
	| "non-interactive"
	| "setting-unreadable"
	| "notice-not-shown"
	| "notice-this-run"
	| "setting-off"
	| "setting-on";

/** The decision rows that block every consent write as well as every send (rows 1-4). */
export type BlockingSwitch = Extract<DecidedBy, "do-not-track" | "aidemd-disabled" | "ci" | "non-interactive">;

/** The answer to "may this process send": allowed only when the setting is on and nothing blocks it. */
export type Decision =
	| { allowed: true; decidedBy: "setting-on" }
	| { allowed: false; decidedBy: Exclude<DecidedBy, "setting-on"> };

/** What recording the notice as shown did. */
export type NoticeOutcome =
	| { outcome: "recorded" }
	| { outcome: "already-shown" }
	| { outcome: "refused"; decidedBy: BlockingSwitch };

/** What turning telemetry on did; `noticeRecorded` is true when this call recorded the notice as shown for the first time. */
export type TurnOnOutcome =
	| { outcome: "turned-on"; noticeRecorded: boolean }
	| { outcome: "already-on" }
	| { outcome: "refused"; decidedBy: BlockingSwitch };

/** One day's tool-call tally as read from disk: raw tool names (not yet folded into `unknown`) and agent counts. */
export type DayTally = {
	toolCalls: Record<string, number>;
	agents: Record<Agent, number>;
};

/**
 * A key of the on-disk tool-call tally: the server's own tool list, or `unknown`.
 * It is not a key of the ping, whose keys come from the contract.
 */
export type ToolCallKey = ToolName | "unknown";

/** One day's usage as the contract's fixed counts and buckets; every key is always present and zero-filled. */
export type UsageCounts = Pick<
	PingV2,
	"sessions" | "phases" | "qa" | "toolCalls" | "agents" | "sessionLength" | "phasesPerSession" | "phaseDurations" | "projects" | "sessionsPerProject"
>;

/** The runtime facts the envelope carries: AIDEMD version, launch kind, OS and the Node major version. */
export type RuntimeFacts = Pick<PingV2, "aidemdVersion" | "launch" | "os" | "node">;

/**
 * The daily ping as the contract's version 2, with the install id widened for the status preview.
 * `Id` is `string` when sent (then it is a `PingV2`) and `string | null` before an id exists.
 */
export type UsagePayload<Id extends string | null = string> = Omit<PingV2, "installId"> & { installId: Id };

/**
 * One session's records as the composition hands them to countUsage.
 * `project` is an opaque number standing for the project whose session log holds the session's first event,
 * used only to count distinct projects, never a key, name or path.
 */
export type SessionEvents = {
	sessionId: string;
	project: number;
	events: ObserverEvent[];
};

/** The callback sendPing receives to build one day's payload; handed in by the observer so telemetry never imports the event readers. */
export type ComposePing = (input: { day: string; installId: string }) => Promise<UsagePayload>;

/** Why a post failed: timed out, could not connect, answered non-2xx, or the body is over the contract's `maxPingBytes` so nothing was posted. */
export type PingErrorCode = "TIMEOUT" | "UNREACHABLE" | "REJECTED" | "TOO_LARGE";

/**
 * The outcome of one post to the listener; failures are returned, never thrown.
 * `reason` is present only when the listener answered 400 with a body the contract's `refused` schema accepts; the listener's own `message` is never kept.
 */
export type PingResult =
	| { data: { status: number }; error?: never }
	| { data?: never; error: { code: PingErrorCode; message: string; reason?: RefusalReason } };

/**
 * What sendPing's per-day loop did: one entry per day it handled, and what stopped it early, if anything.
 * `refused` means the contract's check refused the ping, so it was never posted; `version-unknown` means this AIDEMD's own version is not one the contract accepts, so the pass stopped before composing and claimed nothing.
 */
export type SendReport = {
	days: { day: string; outcome: "sent" | "failed" | "empty" | "switched-off" | "refused" }[];
	stoppedBy: DecidedBy | "claim-failed" | "compose-failed" | "version-unknown" | null;
};
