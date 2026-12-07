import { describe, it, expect, expectTypeOf } from "vitest";
import parseLines from "@/service/session/records/shared/readSessionLog/parseLines/index.js";
import {
	beginInputSchema,
	inputSchema,
	movedInputSchema,
	schema,
	SCHEMA_VERSION,
	type ObserverEvent,
} from "@/service/session/records/shared/schema/index.js";

const ENVELOPE = {
	v: 2,
	ts: "2026-11-22T10:00:00.000Z",
	sessionId: "20261122T100000000Z-abc123",
	seq: 1,
	pid: 4242,
};

/** Minimal valid agent input per kind. */
const MINIMAL: Record<string, Record<string, unknown>> = {
	prompt: { kind: "prompt", text: "do the thing" },
	task: { kind: "task", slug: "a-task", action: "picked" },
	pipeline_started: { kind: "pipeline_started", pipeline: "a-task", phase: "spec" },
	pipeline_finished: { kind: "pipeline_finished", pipeline: "a-task", result: "completed" },
	phase_skipped: { kind: "phase_skipped", pipeline: "a-task", phase: "research", reason: "routing" },
	phase_started: { kind: "phase_started", pipeline: "a-task", phase: "build", agent: "implementor", module: "src/x" },
	phase_finished: { kind: "phase_finished", pipeline: "a-task", phase: "qa", agent: "aide-qa", module: "src/x" },
	gate_waiting: { kind: "gate_waiting", pipeline: "a-task", gate: "plan", file: "src/x/plan.aide" },
	gate_resolved: { kind: "gate_resolved", pipeline: "a-task", gate: "plan", file: "src/x/plan.aide" },
	plan_step_checked: { kind: "plan_step_checked", pipeline: "a-task", module: "src/x", step: "3a" },
	qa_verdict: { kind: "qa_verdict", pipeline: "a-task", module: "src/x", verdict: "passed" },
	file_written: { kind: "file_written", path: "src/x/index.ts", action: "created" },
	commit: { kind: "commit", sha: "abc1234" },
	release: { kind: "release", version: "0.16.0" },
	error: { kind: "error", message: "boom" },
};

const KINDS = Object.keys(MINIMAL);

/** The six kinds that carry a required `pipeline` from v2 on. */
const PIPELINE_KINDS = [
	"phase_started",
	"phase_finished",
	"gate_waiting",
	"gate_resolved",
	"plan_step_checked",
	"qa_verdict",
];

/** The three kinds that exist only from v2 on. */
const V2_ONLY_KINDS = ["pipeline_started", "pipeline_finished", "phase_skipped"];

/** Required fields per kind (everything except `kind`) that can be dropped. */
const REQUIRED: Array<[string, string]> = [
	["prompt", "text"],
	["task", "slug"],
	["task", "action"],
	["pipeline_started", "pipeline"],
	["pipeline_started", "phase"],
	["pipeline_finished", "pipeline"],
	["pipeline_finished", "result"],
	["phase_skipped", "pipeline"],
	["phase_skipped", "phase"],
	["phase_skipped", "reason"],
	["phase_started", "pipeline"],
	["phase_finished", "pipeline"],
	["gate_waiting", "pipeline"],
	["gate_resolved", "pipeline"],
	["plan_step_checked", "pipeline"],
	["qa_verdict", "pipeline"],
	["phase_started", "phase"],
	["phase_started", "agent"],
	["phase_started", "module"],
	["phase_finished", "phase"],
	["phase_finished", "agent"],
	["phase_finished", "module"],
	["gate_waiting", "gate"],
	["gate_waiting", "file"],
	["gate_resolved", "gate"],
	["gate_resolved", "file"],
	["plan_step_checked", "module"],
	["plan_step_checked", "step"],
	["qa_verdict", "module"],
	["qa_verdict", "verdict"],
	["file_written", "path"],
	["file_written", "action"],
	["commit", "sha"],
	["release", "version"],
	["error", "message"],
];

function makeStored(kind: string, overrides: Record<string, unknown> = {}) {
	return { ...ENVELOPE, ...MINIMAL[kind], ...overrides };
}

describe("shared/schema", () => {
	it("exports SCHEMA_VERSION 2", () => {
		expect(SCHEMA_VERSION).toBe(2);
	});

	it.each(KINDS)("%s: minimal input parses with inputSchema and stamped with schema", (kind) => {
		expect(inputSchema.safeParse(MINIMAL[kind]).success).toBe(true);
		expect(schema.safeParse(makeStored(kind)).success).toBe(true);
	});

	it.each(REQUIRED)("%s: missing %s is rejected", (kind, field) => {
		const input = { ...MINIMAL[kind] };
		delete input[field];
		expect(inputSchema.safeParse(input).success).toBe(false);
		expect(schema.safeParse({ ...ENVELOPE, ...input }).success).toBe(false);
	});

	it("rejects an unknown kind", () => {
		expect(inputSchema.safeParse({ kind: "nope" }).success).toBe(false);
		expect(schema.safeParse({ ...ENVELOPE, kind: "nope" }).success).toBe(false);
	});

	it.each(KINDS)("%s: an extra key is rejected by both schemas", (kind) => {
		expect(inputSchema.safeParse({ ...MINIMAL[kind], extra: 1 }).success).toBe(false);
		expect(schema.safeParse(makeStored(kind, { extra: 1 })).success).toBe(false);
	});

	it.each(["ts", "seq", "sessionId", "pid", "v"])(
		"inputSchema rejects an input carrying %s",
		(key) => {
			const value = (ENVELOPE as Record<string, unknown>)[key];
			expect(inputSchema.safeParse({ ...MINIMAL.prompt, [key]: value }).success).toBe(false);
		},
	);

	it.each([
		["v: 3", { v: 3 }],
		["v: 0", { v: 0 }],
		["seq: 0", { seq: 0 }],
		["seq: 1.5", { seq: 1.5 }],
		["a non-ISO ts", { ts: "yesterday" }],
		["a sessionId of ../x", { sessionId: "../x" }],
		["pid: 0", { pid: 0 }],
	])("schema rejects %s", (_name, overrides) => {
		expect(schema.safeParse(makeStored("prompt", overrides)).success).toBe(false);
	});

	it("accepts a ts without seconds as zod 3 did, and refuses an offset one", () => {
		expect(schema.safeParse(makeStored("prompt", { ts: "2026-11-22T10:00Z" })).success).toBe(true);
		expect(schema.safeParse(makeStored("prompt", { ts: "2026-11-22T10:00+01:00" })).success).toBe(false);
	});

	it("types pipeline as optional on the stored kinds that gained it in v2", () => {
		expectTypeOf<Extract<ObserverEvent, { kind: "phase_started" }>["pipeline"]>().toEqualTypeOf<string | undefined>();
		expectTypeOf<Extract<ObserverEvent, { kind: "qa_verdict" }>["pipeline"]>().toEqualTypeOf<string | undefined>();
	});

	it("round-trips a 50 000 character prompt with newlines unchanged", () => {
		const head = 'line one\n"quoted"\r\n';
		const text = head + "x".repeat(50_000 - head.length);
		expect(text).toHaveLength(50_000);
		const parsed = schema.parse(makeStored("prompt", { text }));
		expect(parsed.kind === "prompt" && parsed.text).toBe(text);
		expect(inputSchema.parse({ kind: "prompt", text })).toEqual({ kind: "prompt", text });
	});

	it("rejects a phase outside the enum in both schemas", () => {
		const bad = { ...MINIMAL.phase_started, phase: "deploy" };
		expect(inputSchema.safeParse(bad).success).toBe(false);
		expect(schema.safeParse({ ...ENVELOPE, ...bad }).success).toBe(false);
	});

	describe("schema v1 history", () => {
		it.each(PIPELINE_KINDS)("%s: a v1 line without pipeline still parses", (kind) => {
			const { pipeline: _pipeline, ...rest } = MINIMAL[kind];
			expect(schema.safeParse({ ...ENVELOPE, v: 1, ...rest }).success).toBe(true);
		});

		it.each(PIPELINE_KINDS)("%s: a v2 line without pipeline is rejected", (kind) => {
			const { pipeline: _pipeline, ...rest } = MINIMAL[kind];
			expect(schema.safeParse({ ...ENVELOPE, v: 2, ...rest }).success).toBe(false);
		});

		it.each(PIPELINE_KINDS)("%s: a line of either version may carry pipeline", (kind) => {
			expect(schema.safeParse({ ...ENVELOPE, v: 1, ...MINIMAL[kind] }).success).toBe(true);
			expect(schema.safeParse({ ...ENVELOPE, v: 2, ...MINIMAL[kind] }).success).toBe(true);
		});

		it.each(V2_ONLY_KINDS)("%s: a v1 line is rejected, a v2 line accepted", (kind) => {
			expect(schema.safeParse({ ...ENVELOPE, v: 1, ...MINIMAL[kind] }).success).toBe(false);
			expect(schema.safeParse({ ...ENVELOPE, v: 2, ...MINIMAL[kind] }).success).toBe(true);
		});

		it("a v1 prompt still parses", () => {
			expect(schema.safeParse({ ...ENVELOPE, v: 1, ...MINIMAL.prompt }).success).toBe(true);
		});
	});

	it.each(PIPELINE_KINDS)("inputSchema requires pipeline on %s", (kind) => {
		const { pipeline: _pipeline, ...rest } = MINIMAL[kind];
		expect(inputSchema.safeParse(rest).success).toBe(false);
		expect(inputSchema.safeParse(MINIMAL[kind]).success).toBe(true);
	});

	it("rejects a pipeline_finished result outside completed and abandoned", () => {
		const bad = { ...MINIMAL.pipeline_finished, result: "paused" };
		expect(inputSchema.safeParse(bad).success).toBe(false);
		expect(schema.safeParse({ ...ENVELOPE, ...bad }).success).toBe(false);
	});

	it("rejects a commit sha of XYZ", () => {
		expect(inputSchema.safeParse({ kind: "commit", sha: "XYZ" }).success).toBe(false);
	});

	describe("folder_moved (stored only)", () => {
		const MOVED = { kind: "folder_moved", from: "src/old", to: "src/new" };
		const TOO_LONG = "x".repeat(1025);

		it("a stored v2 folder_moved parses", () => {
			expect(schema.safeParse({ ...ENVELOPE, v: 2, ...MOVED }).success).toBe(true);
		});

		it("a v1 folder_moved is rejected", () => {
			expect(schema.safeParse({ ...ENVELOPE, v: 1, ...MOVED }).success).toBe(false);
		});

		it("movedInputSchema accepts the three fields", () => {
			expect(movedInputSchema.safeParse(MOVED).success).toBe(true);
		});

		it.each(["from", "to"])("a missing %s is rejected in schema and movedInputSchema", (field) => {
			const { [field]: _dropped, ...rest } = MOVED as Record<string, unknown>;
			expect(movedInputSchema.safeParse(rest).success).toBe(false);
			expect(schema.safeParse({ ...ENVELOPE, ...rest }).success).toBe(false);
		});

		it.each(["from", "to"])("an empty %s is rejected in schema and movedInputSchema", (field) => {
			const bad = { ...MOVED, [field]: "" };
			expect(movedInputSchema.safeParse(bad).success).toBe(false);
			expect(schema.safeParse({ ...ENVELOPE, ...bad }).success).toBe(false);
		});

		it.each(["from", "to"])("an over-long %s is rejected in schema and movedInputSchema", (field) => {
			const bad = { ...MOVED, [field]: TOO_LONG };
			expect(movedInputSchema.safeParse(bad).success).toBe(false);
			expect(schema.safeParse({ ...ENVELOPE, ...bad }).success).toBe(false);
		});

		it("an unknown field is rejected in schema and movedInputSchema", () => {
			const bad = { ...MOVED, extra: 1 };
			expect(movedInputSchema.safeParse(bad).success).toBe(false);
			expect(schema.safeParse({ ...ENVELOPE, ...bad }).success).toBe(false);
		});

		it("inputSchema rejects it and does not list it among its kinds", () => {
			const kinds = inputSchema.options.map((option) => option.shape.kind.value);

			expect(inputSchema.safeParse(MOVED).success).toBe(false);
			expect(kinds).not.toContain("folder_moved");
		});

		it("SCHEMA_VERSION is still 2", () => {
			expect(SCHEMA_VERSION).toBe(2);
		});
	});
});

/** Minimal valid stored line per stored-only kind of the session guard (never agent input). */
const STORED_ONLY: Record<string, Record<string, unknown>> = {
	orchestration_began: { kind: "orchestration_began" },
	started: { kind: "started", by: "hook" },
	closed: { kind: "closed", how: "end_hook" },
	reopened: { kind: "reopened", by: "prompt" },
	halted: { kind: "halted", holders: [{ sessionId: "20261122T100000000Z-abc123" }] },
	halt_cleared: { kind: "halt_cleared", holders: [{ claudeSessionId: "c1f0a2b3-1111-4222-8333-444455556666" }] },
	cleared: { kind: "cleared", fromClaudeSessionId: "claude-a", toClaudeSessionId: "claude-b" },
	compacted: { kind: "compacted" },
};

describe("shared/schema: the guard's stored-only kinds", () => {
	it.each(Object.keys(STORED_ONLY))("%s: parses stored at v2 and is refused as agent input", (kind) => {
		expect(schema.safeParse({ ...ENVELOPE, v: 2, ...STORED_ONLY[kind] }).success).toBe(true);
		expect(inputSchema.safeParse(STORED_ONLY[kind]).success).toBe(false);
	});

	it.each(Object.keys(STORED_ONLY))("%s: a v1 line is refused", (kind) => {
		expect(schema.safeParse({ ...ENVELOPE, v: 1, ...STORED_ONLY[kind] }).success).toBe(false);
	});

	it.each(Object.keys(STORED_ONLY))("%s: needs the envelope and refuses an extra key", (kind) => {
		expect(schema.safeParse(STORED_ONLY[kind]).success).toBe(false);
		expect(schema.safeParse({ ...ENVELOPE, ...STORED_ONLY[kind], extra: 1 }).success).toBe(false);
	});

	it("keeps the input kinds free of every stored-only kind", () => {
		const kinds = inputSchema.options.map((option) => option.shape.kind.value);
		for (const kind of Object.keys(STORED_ONLY)) expect(kinds).not.toContain(kind);
	});

	it("SCHEMA_VERSION stays 2", () => {
		expect(SCHEMA_VERSION).toBe(2);
	});

	describe("orchestration_began", () => {
		it("carries projectRoot and kanbanTag as given, and no key the agent did not send", () => {
			const bare = schema.parse({ ...ENVELOPE, ...STORED_ONLY.orchestration_began });
			expect("projectRoot" in bare).toBe(false);
			expect("kanbanTag" in bare).toBe(false);
			const full = schema.parse({
				...ENVELOPE,
				kind: "orchestration_began",
				projectRoot: "/work/app",
				kanbanTag: "aidemd-mcp",
			});
			expect(full).toMatchObject({ projectRoot: "/work/app", kanbanTag: "aidemd-mcp" });
		});

		it("refuses a brainPath", () => {
			const bad = { kind: "orchestration_began", brainPath: "/brain" };
			expect(schema.safeParse({ ...ENVELOPE, ...bad }).success).toBe(false);
			expect(beginInputSchema.safeParse(bad).success).toBe(false);
		});

		it("refuses an empty projectRoot and an over-long kanbanTag", () => {
			expect(schema.safeParse({ ...ENVELOPE, kind: "orchestration_began", projectRoot: "" }).success).toBe(false);
			expect(
				schema.safeParse({ ...ENVELOPE, kind: "orchestration_began", kanbanTag: "x".repeat(201) }).success,
			).toBe(false);
		});
	});

	describe("closed", () => {
		it("refuses bySessionId with end_hook", () => {
			const bad = { kind: "closed", how: "end_hook", bySessionId: "20261122T100000000Z-abc123" };
			expect(schema.safeParse({ ...ENVELOPE, ...bad }).success).toBe(false);
		});

		it("requires bySessionId with other_session", () => {
			expect(schema.safeParse({ ...ENVELOPE, kind: "closed", how: "other_session" }).success).toBe(false);
			expect(
				schema.safeParse({
					...ENVELOPE,
					kind: "closed",
					how: "other_session",
					bySessionId: "20261122T100000000Z-abc123",
				}).success,
			).toBe(true);
		});

		it("refuses a how outside the two values and an unsafe bySessionId", () => {
			expect(schema.safeParse({ ...ENVELOPE, kind: "closed", how: "transcript" }).success).toBe(false);
			expect(
				schema.safeParse({ ...ENVELOPE, kind: "closed", how: "other_session", bySessionId: "../x" }).success,
			).toBe(false);
		});
	});

	describe("started, reopened, holds and clear", () => {
		it("started refuses a by outside hook and server and an unsafe claudeSessionId", () => {
			expect(schema.safeParse({ ...ENVELOPE, kind: "started", by: "agent" }).success).toBe(false);
			expect(
				schema.safeParse({ ...ENVELOPE, kind: "started", by: "server", claudeSessionId: "a/b" }).success,
			).toBe(false);
		});

		it.each(["prompt", "tool_call", "report", "session_start"])("reopened accepts by %s", (by) => {
			expect(schema.safeParse({ ...ENVELOPE, kind: "reopened", by }).success).toBe(true);
		});

		it("reopened refuses another by", () => {
			expect(schema.safeParse({ ...ENVELOPE, kind: "reopened", by: "timer" }).success).toBe(false);
		});

		it.each(["halted", "halt_cleared"])("%s: needs at least one holder", (kind) => {
			expect(schema.safeParse({ ...ENVELOPE, kind, holders: [] }).success).toBe(false);
			expect(schema.safeParse({ ...ENVELOPE, kind }).success).toBe(false);
		});

		it.each(["halted", "halt_cleared"])("%s: a holder is exactly a sessionId or a claudeSessionId", (kind) => {
			const both = [{ sessionId: "a1", claudeSessionId: "b2" }];
			const neither = [{}];
			const unsafe = [{ sessionId: "../x" }];
			for (const holders of [both, neither, unsafe]) {
				expect(schema.safeParse({ ...ENVELOPE, kind, holders }).success).toBe(false);
			}
		});

		it("cleared needs both ids and compacted takes no field", () => {
			expect(schema.safeParse({ ...ENVELOPE, kind: "cleared", fromClaudeSessionId: "a" }).success).toBe(false);
			expect(schema.safeParse({ ...ENVELOPE, kind: "compacted", note: "x" }).success).toBe(false);
		});
	});

	describe("beginInputSchema", () => {
		it("accepts the two fields, either, or none", () => {
			expect(beginInputSchema.safeParse({}).success).toBe(true);
			expect(beginInputSchema.safeParse({ projectRoot: "/work/app" }).success).toBe(true);
			expect(beginInputSchema.safeParse({ projectRoot: "/work/app", kanbanTag: "t" }).success).toBe(true);
		});

		it("is strict: a kind, an envelope field or any other key is refused", () => {
			expect(beginInputSchema.safeParse({ kind: "orchestration_began" }).success).toBe(false);
			expect(beginInputSchema.safeParse({ ts: ENVELOPE.ts }).success).toBe(false);
			expect(beginInputSchema.safeParse({ extra: 1 }).success).toBe(false);
		});

		it("adds no key the agent did not send", () => {
			expect(Object.keys(beginInputSchema.parse({ kanbanTag: "t" }))).toEqual(["kanbanTag"]);
		});
	});
});

describe("shared/schema: the retired session_started kind", () => {
	const OLD_LINE = { ...ENVELOPE, v: 2, kind: "session_started", projectRoot: "/work/app", kanbanTag: "t" };

	it("inputSchema treats it as an unknown kind", () => {
		expect(inputSchema.safeParse({ kind: "session_started" }).success).toBe(false);
		const kinds = inputSchema.options.map((option) => option.shape.kind.value);
		expect(kinds).not.toContain("session_started");
	});

	it("schema treats it as an unknown kind", () => {
		expect(schema.safeParse(OLD_LINE).success).toBe(false);
	});

	it("a log holding an old line reads every other line and skips that one alone", () => {
		const release = { ...ENVELOPE, seq: 2, kind: "release", version: "1.0.0" };
		const prompt = { ...ENVELOPE, seq: 3, kind: "prompt", text: "go" };
		const content = [OLD_LINE, release, prompt].map((line) => JSON.stringify(line)).join("\n") + "\n";

		const { events, skippedLines } = parseLines({ content, sessionId: ENVELOPE.sessionId });

		expect(events.map((event) => event.kind)).toEqual(["release", "prompt"]);
		expect(skippedLines).toBe(1);
	});
});
