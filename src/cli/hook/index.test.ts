import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveSessionLog from "@/util/runtimePaths/resolveSessionLog/index.js";
import resolveStatusIndex from "@/util/runtimePaths/resolveStatusIndex/index.js";
import touchPresence from "@/service/session/records/touchPresence/index.js";
import pingObserver from "@/service/session/records/touchPresence/pingObserver/index.js";
import launchObserver from "../shared/launchObserver/index.js";
import hook from "./index.js";

// The real touchPresence by default, so a test can swap one call for a mock or a throw.
vi.mock("@/service/session/records/touchPresence/index.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/service/session/records/touchPresence/index.js")>();
	return { default: vi.fn(actual.default) };
});

// The real ping by default, so the order test can see what exists on disk when it goes out.
vi.mock("@/service/session/records/touchPresence/pingObserver/index.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/service/session/records/touchPresence/pingObserver/index.js")>();
	return { default: vi.fn(actual.default) };
});

// No test starts a real observer: the launch is replaced by a spy.
vi.mock("../shared/launchObserver/index.js", () => ({ default: vi.fn() }));

const CLAUDE = "claude-aaaa";
const OBSERVER = "20261125T100000000Z-abc123";
const OBSERVER_TOOL = "mcp__aide__aide_session_event";

let appData: string;
let projectRoot: string;
let projectKey: string;
let stdoutWrite: MockInstance<typeof process.stdout.write>;
let stderrWrite: MockInstance<typeof process.stderr.write>;

function stdinOf(input: unknown): Readable {
	return Readable.from([typeof input === "string" ? input : JSON.stringify(input)]);
}

function makeInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return { session_id: CLAUDE, hook_event_name: "UserPromptSubmit", cwd: projectRoot, ...overrides };
}

function makeTaggedReply(): Record<string, unknown> {
	return {
		content: [{ type: "text", text: `{"logged":"written"}\n[observer-session ${OBSERVER}]` }],
	};
}

async function readStored(): Promise<Record<string, unknown>> {
	return JSON.parse(await readFile(resolvePresenceFile({ projectKey, claudeSessionId: CLAUDE }), "utf-8"));
}

async function run(input: unknown, at = "2026-11-25T10:00:10.000Z", env: NodeJS.ProcessEnv = {}): Promise<void> {
	await hook({ stdin: stdinOf(input), env, now: () => new Date(at) });
}

/** The stored lines of one conversation's log, or an empty list when it has no log file. */
function readLines(logId: string): Record<string, unknown>[] {
	const file = resolveSessionLog({ projectKey, sessionId: logId });
	if (!existsSync(file)) return [];
	return readFileSync(file, "utf-8")
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line));
}

/** The `kind` of every line of one log, in order. */
function kindsOf(logId: string): unknown[] {
	return readLines(logId).map((line) => line.kind);
}

async function readStoredFor(claudeSessionId: string): Promise<Record<string, unknown>> {
	return JSON.parse(await readFile(resolvePresenceFile({ projectKey, claudeSessionId }), "utf-8"));
}

beforeEach(async () => {
	appData = await mkdtemp(path.join(tmpdir(), "aide-hook-appdata-"));
	projectRoot = await mkdtemp(path.join(tmpdir(), "aide-hook-project-"));
	vi.stubEnv("AIDEMD_HOME", path.join(appData, "aidemd"));
	projectKey = resolve({ projectRoot }).projectKey;
	stdoutWrite = vi.spyOn(process.stdout, "write").mockReturnValue(true);
	stderrWrite = vi.spyOn(process.stderr, "write").mockReturnValue(true);
});

afterEach(async () => {
	stdoutWrite.mockRestore();
	stderrWrite.mockRestore();
	vi.mocked(touchPresence).mockClear();
	vi.mocked(pingObserver).mockClear();
	vi.mocked(launchObserver).mockReset();
	vi.unstubAllEnvs();
	await rm(appData, { recursive: true, force: true });
	await rm(projectRoot, { recursive: true, force: true });
});

describe("hook", () => {
	it("writes linked working presence for a tagged aide_session_event reply", async () => {
		await run(
			makeInput({
				hook_event_name: "PostToolUse",
				tool_name: OBSERVER_TOOL,
				tool_response: makeTaggedReply(),
				transcript_path: "/t/a.jsonl",
			}),
		);

		expect(await readStored()).toMatchObject({
			claudeSessionId: CLAUDE,
			state: "working",
			hookEvent: "PostToolUse",
			sessionId: OBSERVER,
			transcriptPath: "/t/a.jsonl",
			at: "2026-11-25T10:00:10.000Z",
		});
	});

	it("passes the mapped call to touchPresence", async () => {
		await run(makeInput({ hook_event_name: "Stop" }));

		expect(touchPresence).toHaveBeenCalledWith(
			{
				projectRoot,
				claudeSessionId: CLAUDE,
				hookEvent: "Stop",
				state: "waiting",
				at: "2026-11-25T10:00:10.000Z",
				transcriptPath: undefined,
				linkSessionId: undefined,
				claudePid: undefined,
			},
			{ beforePing: expect.any(Function) },
		);
	});

	it("passes the Claude process id from CLAUDE_PID to touchPresence", async () => {
		await run(makeInput({ hook_event_name: "Stop" }), undefined, { CLAUDE_PID: "31456" });

		expect(vi.mocked(touchPresence).mock.calls[0][0].claudePid).toBe(31456);
	});

	it("prefers CLAUDE_PROJECT_DIR over the input cwd", async () => {
		await hook({
			stdin: stdinOf(makeInput({ cwd: "/somewhere/else" })),
			env: { CLAUDE_PROJECT_DIR: projectRoot },
			now: () => new Date("2026-11-25T10:00:10.000Z"),
		});

		expect(vi.mocked(touchPresence).mock.calls[0][0].projectRoot).toBe(projectRoot);
	});

	it("writes waiting presence for Stop", async () => {
		await run(makeInput({ hook_event_name: "Stop" }));

		expect(await readStored()).toMatchObject({ state: "waiting", hookEvent: "Stop" });
	});

	describe("conversation log", () => {
		const PID = { CLAUDE_PID: "31456" };
		const OTHER = "claude-bbbb";
		const AT = "2026-11-25T10:00:10.000Z";

		it.each([
			["a plain session", {}],
			["an /aide session", { tool_name: OBSERVER_TOOL }],
		])("a SessionStart creates one log with one started{hook} and an index entry for %s", async (_name, extra) => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup", ...extra }));

			expect(readLines(CLAUDE)).toMatchObject([{ kind: "started", by: "hook", claudeSessionId: CLAUDE }]);
			const index = JSON.parse(await readFile(resolveStatusIndex({ projectKey }), "utf-8"));
			expect(index.logs[CLAUDE]).toBeDefined();
			expect(await readStored()).toMatchObject({ sessionId: CLAUDE });
		});

		it("a second SessionStart (resume) writes no second started", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "SessionStart", source: "resume" }), "2026-11-25T10:10:00.000Z");

			expect(kindsOf(CLAUDE)).toEqual(["started"]);
		});

		it("SessionEnd appends closed{end_hook} once", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "SessionEnd", reason: "other" }), "2026-11-25T10:05:00.000Z");
			await run(makeInput({ hook_event_name: "SessionEnd", reason: "other" }), "2026-11-25T10:05:01.000Z");

			expect(readLines(CLAUDE)).toMatchObject([{ kind: "started" }, { kind: "closed", how: "end_hook" }]);
			expect(await readStored()).toMatchObject({ state: "ended", hookEvent: "SessionEnd" });
		});

		it("a prompt in a closed session appends reopened{prompt}", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "SessionEnd", reason: "other" }));
			await run(makeInput({ hook_event_name: "UserPromptSubmit" }));

			expect(readLines(CLAUDE)).toMatchObject([{ kind: "started" }, { kind: "closed" }, { kind: "reopened", by: "prompt" }]);
		});

		it("a tool call in a closed session appends reopened{tool_call}", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "SessionEnd", reason: "other" }));
			await run(makeInput({ hook_event_name: "PostToolUse", tool_name: "Bash" }));

			expect(readLines(CLAUDE)).toMatchObject([
				{ kind: "started" },
				{ kind: "closed" },
				{ kind: "reopened", by: "tool_call" },
			]);
		});

		it("a prompt in an open session writes no line", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "UserPromptSubmit" }));

			expect(kindsOf(CLAUDE)).toEqual(["started"]);
		});

		it("SessionEnd with reason clear then SessionStart clear with the same CLAUDE_PID joins the new id to the same log", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }), AT, PID);
			await run(makeInput({ hook_event_name: "SessionEnd", reason: "clear" }), AT, PID);
			await run(makeInput({ hook_event_name: "SessionStart", source: "clear", session_id: OTHER }), AT, PID);

			expect(readLines(CLAUDE)).toMatchObject([
				{ kind: "started" },
				{ kind: "cleared", fromClaudeSessionId: CLAUDE, toClaudeSessionId: OTHER },
			]);
			expect(readLines(OTHER)).toEqual([]);
			expect(await readStoredFor(OTHER)).toMatchObject({ sessionId: CLAUDE, claudePid: 31456 });
		});

		it("a SessionStart clear with no SessionEnd before it joins the same way", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }), AT, PID);
			await run(makeInput({ hook_event_name: "SessionStart", source: "clear", session_id: OTHER }), AT, PID);

			expect(kindsOf(CLAUDE)).toEqual(["started", "cleared"]);
			expect(readLines(OTHER)).toEqual([]);
		});

		it("a repeated SessionStart clear records cleared once", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }), AT, PID);
			await run(makeInput({ hook_event_name: "SessionStart", source: "clear", session_id: OTHER }), AT, PID);
			await run(makeInput({ hook_event_name: "SessionStart", source: "clear", session_id: OTHER }), AT, PID);

			expect(kindsOf(CLAUDE)).toEqual(["started", "cleared"]);
		});

		it("two conversations with different CLAUDE_PID values clearing at once each join their own log", async () => {
			const SECOND = "claude-cccc";
			const SECOND_CLEARED = "claude-dddd";
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }), AT, { CLAUDE_PID: "100" });
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup", session_id: SECOND }), AT, {
				CLAUDE_PID: "200",
			});
			await Promise.all([
				run(makeInput({ hook_event_name: "SessionStart", source: "clear", session_id: OTHER }), AT, { CLAUDE_PID: "100" }),
				run(makeInput({ hook_event_name: "SessionStart", source: "clear", session_id: SECOND_CLEARED }), AT, {
					CLAUDE_PID: "200",
				}),
			]);

			expect(readLines(CLAUDE)).toMatchObject([
				{ kind: "started" },
				{ kind: "cleared", fromClaudeSessionId: CLAUDE, toClaudeSessionId: OTHER },
			]);
			expect(readLines(SECOND)).toMatchObject([
				{ kind: "started" },
				{ kind: "cleared", fromClaudeSessionId: SECOND, toClaudeSessionId: SECOND_CLEARED },
			]);
		});

		it("a SessionStart clear with no CLAUDE_PID opens the new id's own log", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }), AT, PID);
			await run(makeInput({ hook_event_name: "SessionStart", source: "clear", session_id: OTHER }));

			expect(kindsOf(CLAUDE)).toEqual(["started"]);
			expect(readLines(OTHER)).toMatchObject([{ kind: "started", by: "hook", claudeSessionId: OTHER }]);
		});

		it("every presence written carries the hook's claudePid", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }), AT, PID);
			expect(await readStored()).toMatchObject({ claudePid: 31456 });

			await run(makeInput({ hook_event_name: "Stop" }), "2026-11-25T10:01:00.000Z", PID);
			expect(await readStored()).toMatchObject({ claudePid: 31456, state: "waiting" });
		});

		it("SessionStart source compact appends compacted only", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "SessionStart", source: "compact" }));

			expect(kindsOf(CLAUDE)).toEqual(["started", "compacted"]);
		});

		it("Stop writes no status line", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "Stop" }));

			expect(kindsOf(CLAUDE)).toEqual(["started"]);
		});

		it("SessionEnd with reason clear writes no closed line", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "SessionEnd", reason: "clear" }));

			expect(kindsOf(CLAUDE)).toEqual(["started"]);
		});

		it("prints nothing for any conversation-log call", async () => {
			await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));
			await run(makeInput({ hook_event_name: "SessionEnd", reason: "other" }));

			expect(stdoutWrite).not.toHaveBeenCalled();
			expect(stderrWrite).not.toHaveBeenCalled();
		});
	});

	it("keeps the earlier observer link when a resumed Claude session relinks to a later observer session", async () => {
		const LATER = "20261125T110000000Z-def456";
		const taggedReplyFor = (id: string): Record<string, unknown> => ({
			content: [{ type: "text", text: `{"logged":"written"}\n[observer-session ${id}]` }],
		});

		await run(
			makeInput({ hook_event_name: "PostToolUse", tool_name: OBSERVER_TOOL, tool_response: taggedReplyFor(OBSERVER) }),
		);
		await run(makeInput({ hook_event_name: "SessionStart", source: "resume" }), "2026-11-25T10:30:00.000Z");
		await run(
			makeInput({ hook_event_name: "PostToolUse", tool_name: OBSERVER_TOOL, tool_response: taggedReplyFor(LATER) }),
			"2026-11-25T11:00:10.000Z",
		);

		expect(await readStored()).toMatchObject({ sessionId: LATER, earlierSessionIds: [OBSERVER] });
		expect(await readdir(projectRoot)).toEqual([]);
	});

	it("writes nothing under the project root", async () => {
		await run(makeInput({ hook_event_name: "Stop" }));

		expect(await readdir(projectRoot)).toEqual([]);
	});

	it.each([
		["malformed JSON", "{not json"],
		["a missing session_id", { hook_event_name: "Stop", cwd: "/x" }],
		["a session_id with a path separator", { session_id: "../evil", hook_event_name: "Stop", cwd: "/x" }],
		["an unknown event", { session_id: CLAUDE, hook_event_name: "PreToolUse", cwd: "/x" }],
		["no resolvable root", { session_id: CLAUDE, hook_event_name: "Stop" }],
	])("does nothing for %s and prints nothing", async (_name, input) => {
		await hook({ stdin: stdinOf(input), env: {}, now: () => new Date() });

		expect(touchPresence).not.toHaveBeenCalled();
		expect(stdoutWrite).not.toHaveBeenCalled();
		expect(stderrWrite).not.toHaveBeenCalled();
	});

	it("resolves within the deadline on a never-ending stdin, printing nothing", async () => {
		const stdin = new PassThrough();
		const started = Date.now();

		await hook({ stdin, env: {}, now: () => new Date() });

		expect(Date.now() - started).toBeLessThan(1500);
		expect(stdoutWrite).not.toHaveBeenCalled();
		expect(stderrWrite).not.toHaveBeenCalled();
		stdin.destroy();
	});

	it("has presence and the status line on disk when the observer is pinged", async () => {
		let seenAtPing: { presence: unknown; kinds: unknown[] } | undefined;
		vi.mocked(pingObserver).mockImplementationOnce(async () => {
			seenAtPing = {
				presence: existsSync(resolvePresenceFile({ projectKey, claudeSessionId: CLAUDE })),
				kinds: kindsOf(CLAUDE),
			};
			return false;
		});

		await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));

		expect(pingObserver).toHaveBeenCalledTimes(1);
		expect(seenAtPing).toEqual({ presence: true, kinds: ["started"] });
		expect(launchObserver).toHaveBeenCalledTimes(1);
	});

	it("still records the status line when touchPresence fails before its write", async () => {
		vi.mocked(touchPresence).mockResolvedValueOnce({ written: false, linkedSessionId: null, delivered: false, pinged: false });

		await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));

		expect(kindsOf(CLAUDE)).toEqual(["started"]);
	});

	it("resolves quietly when touchPresence throws", async () => {
		vi.mocked(touchPresence).mockRejectedValueOnce(new Error("boom"));

		await expect(run(makeInput())).resolves.toBeUndefined();

		expect(stdoutWrite).not.toHaveBeenCalled();
		expect(stderrWrite).not.toHaveBeenCalled();
	});
});

describe("hook observer launch (brief commitment #24)", () => {
	const OUTCOME = { written: true, linkedSessionId: null };

	it("launches the observer with the process entry script when the ping was attempted and not delivered", async () => {
		vi.mocked(touchPresence).mockResolvedValueOnce({ ...OUTCOME, pinged: true, delivered: false });

		await run(makeInput());

		expect(launchObserver).toHaveBeenCalledTimes(1);
		expect(launchObserver).toHaveBeenCalledWith({ entryScript: process.argv[1] });
	});

	it("launches for a Stop whose refreshed ping finds the observer down", async () => {
		vi.mocked(touchPresence).mockResolvedValueOnce({ ...OUTCOME, pinged: true, delivered: false });

		await run(makeInput({ hook_event_name: "Stop" }));

		expect(launchObserver).toHaveBeenCalledTimes(1);
	});

	it("does not launch when the ping was delivered", async () => {
		vi.mocked(touchPresence).mockResolvedValueOnce({ ...OUTCOME, pinged: true, delivered: true });

		await run(makeInput());

		expect(launchObserver).not.toHaveBeenCalled();
	});

	it("does not launch when the ping was skipped", async () => {
		vi.mocked(touchPresence).mockResolvedValueOnce({ ...OUTCOME, pinged: false, delivered: false });

		await run(makeInput());

		expect(launchObserver).not.toHaveBeenCalled();
	});

	it("launches once for a first call and not for an unchanged repeat inside the refresh window", async () => {
		await run(makeInput({ hook_event_name: "Stop" }));
		await run(makeInput({ hook_event_name: "Stop" }), "2026-11-25T10:00:11.000Z");

		expect(launchObserver).toHaveBeenCalledTimes(1);
	});

	it("still records the status step when the launch is attempted", async () => {
		await run(makeInput({ hook_event_name: "SessionStart", source: "startup" }));

		expect(launchObserver).toHaveBeenCalledTimes(1);
		expect(existsSync(resolveStatusIndex({ projectKey }))).toBe(true);
	});
});

describe("hook import graph (brief commitment #103)", () => {
	const SRC = path.resolve(__dirname, "../..");
	const FORBIDDEN = [
		"@modelcontextprotocol/sdk",
		"ink",
		"react",
		"yaml",
		// The contract's entry builds every ping schema with zod 4 at import, so reaching it would break the zod-free hook path (brief #150)
		// without the zod specifier ever appearing in our source; the walk does not follow bare package specifiers, so the package itself must be named.
		"@aidemd-mcp/telemetry-contract",
		"@/tools/",
		"@/observer/",
		"@/service/observer/status",
		"@/service/observer/kanban",
	];
	// Runtime imports only: `import type` is erased and loads nothing.
	const SPECIFIER =
		/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^'";]*?from\s+["']([^"']+)["']|(?:^|\n)\s*import\s+["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;

	function isForbidden(specifier: string): boolean {
		return FORBIDDEN.some((name) =>
			name.endsWith("/") ? specifier.startsWith(name) : specifier === name || specifier.startsWith(`${name}/`),
		);
	}

	function resolveSource(specifier: string, from: string): string | null {
		const base = specifier.startsWith("@/")
			? path.join(SRC, specifier.slice(2))
			: specifier.startsWith(".")
				? path.resolve(path.dirname(from), specifier)
				: null;
		if (base === null) return null;
		const stem = base.replace(/\.js$/, "");
		const candidates = [`${stem}.ts`, `${stem}.tsx`, path.join(stem, "index.ts"), path.join(stem, "index.tsx")];
		return candidates.find((candidate) => existsSync(candidate)) ?? null;
	}

	// A static ESM import of an http builtin builds its ESM namespace, which loads undici and worker_threads.
	const HTTP_BUILTIN = /^(?:node:)?https?$/;

	// `zod` itself or any `zod/...` subpath: zod costs about 30-50 ms of every hook run (brief commitment #150).
	const ZOD_SPECIFIER = /^zod(?:\/|$)/;

	// A call of the global client: `fetch(` not preceded by `.`, a word character or `$`.
	const GLOBAL_FETCH = /(?<![.\w$])fetch\s*\(/;

	function stripComments(source: string): string {
		return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
	}

	function walk(entry: string): {
		files: Set<string>;
		forbidden: string[];
		fetchCalls: string[];
		httpImports: string[];
		zodImports: string[];
	} {
		const files = new Set<string>();
		const forbidden: string[] = [];
		const fetchCalls: string[] = [];
		const httpImports: string[] = [];
		const zodImports: string[] = [];
		const queue = [entry];
		while (queue.length > 0) {
			const file = queue.pop() as string;
			if (files.has(file)) continue;
			files.add(file);
			const source = readFileSync(file, "utf-8");
			if (GLOBAL_FETCH.test(stripComments(source))) fetchCalls.push(path.relative(SRC, file));
			for (const match of source.matchAll(SPECIFIER)) {
				const specifier = match[1] ?? match[2] ?? match[3];
				if (isForbidden(specifier)) forbidden.push(`${path.relative(SRC, file)} -> ${specifier}`);
				if (ZOD_SPECIFIER.test(specifier)) zodImports.push(`${path.relative(SRC, file)} -> ${specifier}`);
				if (HTTP_BUILTIN.test(specifier)) httpImports.push(`${path.relative(SRC, file)} -> ${specifier}`);
				const next = resolveSource(specifier, file);
				if (next !== null) queue.push(next);
			}
		}
		return { files, forbidden, fetchCalls, httpImports, zodImports };
	}

	it("forbids the telemetry contract package, so removing it from FORBIDDEN fails loudly", () => {
		expect(FORBIDDEN).toContain("@aidemd-mcp/telemetry-contract");
		expect(isForbidden("@aidemd-mcp/telemetry-contract/check")).toBe(true);
	});

	it("never reaches the MCP SDK, ink, react, yaml, the tools, the observer page or the status and kanban services", () => {
		const { files, forbidden } = walk(path.join(SRC, "cli/hook/index.ts"));

		// A walk that found nothing would pass vacuously.
		expect([...files].map((file) => path.relative(SRC, file).replace(/\\/g, "/"))).toContain(
			"service/session/records/touchPresence/index.ts",
		);
		expect(forbidden).toEqual([]);
	});

	it("never calls the global fetch: the hook's one network call is event's pingObserver on node:http", () => {
		const { fetchCalls } = walk(path.join(SRC, "cli/hook/index.ts"));

		expect(fetchCalls).toEqual([]);
	});

	it("never statically imports node:http or node:https: load them with createRequire(import.meta.url)", () => {
		const { httpImports } = walk(path.join(SRC, "cli/hook/index.ts"));

		// The ESM namespace of node:http loads undici and worker_threads on every hook run (about 40 ms);
		// `createRequire(import.meta.url)("node:http")` (event's pingObserver) loads neither.
		expect(
			httpImports,
			"static import of node:http/node:https on the hook path: its ESM namespace loads undici and worker_threads on every hook run; use createRequire(import.meta.url)",
		).toEqual([]);
	});

	it("never has a runtime import of zod: the hook path is zod-free (brief commitment #150)", () => {
		const { files, zodImports } = walk(path.join(SRC, "cli/hook/index.ts"));

		// A walk that found nothing would pass vacuously.
		const reached = [...files].map((file) => path.relative(SRC, file).replace(/\\/g, "/"));
		expect(reached).toContain("service/session/records/touchPresence/index.ts");
		expect(reached).toContain("service/session/records/shared/presenceRecord/index.ts");
		// The status-step operations and the line contract they build with are walked too, so a zod import in them fails here.
		for (const reachedFile of [
			"cli/hook/runStatusStep/index.ts",
			"service/session/records/openConversation/index.ts",
			"service/session/records/endConversation/index.ts",
			"service/session/records/reopenConversation/index.ts",
			"service/session/records/noteCompaction/index.ts",
			"service/session/records/joinClear/index.ts",
			"service/session/records/linkPresence/index.ts",
			"service/session/records/shared/resolveLogId/index.ts",
			"service/session/records/shared/statusLine/index.ts",
		])
			expect(reached).toContain(reachedFile);
		expect(
			zodImports,
			"runtime import of zod on the hook path (brief #150: the hook path is zod-free; only `import type` from zod is allowed, and nothing on the path needs it): hand-write the contract instead",
		).toEqual([]);
	});
});
