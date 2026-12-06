import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer as createHttpServer, type Server } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import startObserver from "@/observer/index.js";
import touchPresence from "@/service/session/records/touchPresence/index.js";
import resolveLogId from "@/service/session/records/shared/resolveLogId/index.js";
import readObserverRecord from "@/service/session/records/shared/readObserverRecord/index.js";
import isProcessRunning from "@/util/isProcessRunning/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import resolvePresenceFile from "@/util/runtimePaths/resolvePresenceFile/index.js";
import resolveRoot from "@/util/runtimePaths/resolveRoot/index.js";
import resolveStatusIndex from "@/util/runtimePaths/resolveStatusIndex/index.js";

/**
 * Opt-in wall-clock check of the hook's speed budget (brief commitment #103, as amended 2026-11-25,
 * second fix loop). Skipped unless `AIDE_MEASURE_HOOK=1`, because wall time flakes on a loaded machine
 * or in CI.
 *
 * Run: `npm run build`, then `AIDE_MEASURE_HOOK=1 npx vitest run src/cli/hook/index.speed.test.ts`,
 * on an otherwise idle machine. Run it in QA for any plan that touches the hook's path
 * (`src/index.ts`, `src/cli/index.ts`, `src/cli/hook`, `event/touchPresence` and what it imports) and
 * before each publish.
 *
 * Before any timing, a child imports the built hook and prints the loaded builtins that must stay off
 * the path (undici, `worker_threads`, web readable streams). Then each phase runs 40 iterations of
 * one bare `node -e ""` and one `node dist/index.js hook` back to back, alternating which goes first,
 * and judges the median of the per-iteration difference (hook minus bare): pairing cancels slow drifts
 * in machine load and the median ignores spikes. The p95 of the differences is reported, not asserted.
 * A phase whose bare p95 exceeds twice its bare p50 is `inconclusive`: rerun it, never record it as a
 * pass. Every hook run must also stay under the hook's own 1 000 ms deadline.
 *
 * Children run against a temp app-data root and a temp project: never the real per-user folder,
 * never the real observer's port. A hook whose ping goes unanswered launches the observer page
 * (`node dist/index.js view`, detached), so every phase but the launch phase keeps an observer record
 * that answers: a stub server in this process, or the real observer started in this process on a port
 * the test frees itself. Children are spawned asynchronously (and timed with `process.hrtime.bigint()`)
 * so those in-process servers keep answering their pings; a blocking spawn would stall them and charge
 * every ping its full timeout.
 *
 * The conversation-log phases (plan step 4) each run against their own temp app-data root: (a)
 * SessionStart opening a log, (b) SessionEnd closing an open log, (c) UserPromptSubmit reopening a
 * closed log, (d) UserPromptSubmit in an open log (the index fast path), (e) SessionStart with no
 * observer record, so the hook launches the page (the spawned `view` is found through the root's
 * `observer.json`, killed after every iteration, and the test fails when one outlives its iteration or
 * never appears), (f) SessionStart source `clear` joining a log through `CLAUDE_PID` in a project that
 * holds 200 presence files (the presence scan's worst realistic case).
 */

const ITERATIONS = 40;
const QUIET_BUDGET_MS = 175;
const REFRESHING_BUDGET_MS = 200;
const DEADLINE_MS = 1_000;
const NOISE_RATIO = 2;
const CLAUDE = "claude-speed";
const OBSERVER_SESSION = "20261125T100000000Z-speed1";
const SPEED_PID = 4242;
const BULK_PRESENCE_FILES = 200;
const LAUNCH_WAIT_MS = 30_000;
const LAUNCH_POLL_MS = 100;
const ENTRY = path.resolve(__dirname, "../../../dist/index.js");
const HOOK_MODULE = path.resolve(__dirname, "../../../dist/cli/hook/index.js");
const HEAVY_MODULES = /undici|worker_threads|internal\/webstreams\/readablestream/;

type Phase = { name: string; bare: number[]; hook: number[]; differences: number[]; budget: number };

let appData: string;
let projectRoot: string;
let presenceFile: string;
let home: string;
let launchPort: number;
let stopObserver: (() => Promise<void>) | null = null;
const saved: Record<string, string | undefined> = {};

/** The children's environment: the current app-data root, a Claude process id, and a port a launched observer binds (never the real one's). */
function childEnv(claudePid: number = SPEED_PID): NodeJS.ProcessEnv {
	return {
		...process.env,
		AIDEMD_HOME: home,
		CLAUDE_PROJECT_DIR: projectRoot,
		CLAUDE_PID: String(claudePid),
		AIDE_OBSERVER_PORT: String(launchPort),
	};
}

/** Points the children and this process at `dir` as the app-data root. */
function useHome(dir: string): void {
	home = dir;
	process.env.AIDEMD_HOME = dir;
}

/** Wall time in ms from spawn to close of one child, with `stdin` piped in when given. */
function timeChild({ args, stdin, claudePid }: { args: string[]; stdin?: string; claudePid?: number }): Promise<number> {
	return new Promise((done, fail) => {
		const started = process.hrtime.bigint();
		const child = spawn(process.execPath, args, { env: childEnv(claudePid), stdio: ["pipe", "ignore", "ignore"] });
		child.once("error", fail);
		child.once("close", () => done(Number(process.hrtime.bigint() - started) / 1e6));
		child.stdin.end(stdin ?? "");
	});
}

/** Runs one child to completion and returns what it printed on stdout. */
function captureChild(args: string[]): Promise<string> {
	return new Promise((done, fail) => {
		const child = spawn(process.execPath, args, { env: childEnv(), stdio: ["ignore", "pipe", "inherit"] });
		let out = "";
		child.stdout.on("data", (chunk) => (out += chunk));
		child.once("error", fail);
		child.once("close", () => done(out));
	});
}

function hookInput(overrides: Record<string, unknown>): string {
	return JSON.stringify({
		session_id: CLAUDE,
		hook_event_name: "PostToolUse",
		cwd: projectRoot,
		transcript_path: "/speed/transcript.jsonl",
		tool_name: "Bash",
		...overrides,
	});
}

function timeHook(overrides: Record<string, unknown> = {}, claudePid?: number): Promise<number> {
	return timeChild({ args: [ENTRY, "hook"], stdin: hookInput(overrides), claudePid });
}

function timeBare(): Promise<number> {
	return timeChild({ args: ["-e", ""] });
}

/** One hook call of a conversation-log phase: no tool name, the event and Claude session id named. */
function timeSessionHook({
	event,
	id,
	extra = {},
	claudePid,
}: {
	event: "SessionStart" | "SessionEnd" | "UserPromptSubmit";
	id: string;
	extra?: Record<string, unknown>;
	claudePid?: number;
}): Promise<number> {
	return timeHook({ hook_event_name: event, session_id: id, tool_name: undefined, ...extra }, claudePid);
}

/** Drops the presence file and links the session again with one untimed call, so its `at` is fresh. */
async function seed(): Promise<string> {
	await rm(presenceFile, { force: true });
	await timeHook({
		tool_name: "mcp__aide__aide_observer_event",
		tool_response: { content: [{ type: "text", text: `{"logged":"written"}\n[observer-session ${OBSERVER_SESSION}]` }] },
	});
	return storedAt();
}

async function storedAt(): Promise<string> {
	return (JSON.parse(await readFile(presenceFile, "utf-8")) as { at: string }).at;
}

function percentile({ samples, p }: { samples: number[]; p: number }): number {
	const sorted = [...samples].sort((a, b) => a - b);
	return sorted[Math.ceil(p * sorted.length) - 1];
}

function median(samples: number[]): number {
	const sorted = [...samples].sort((a, b) => a - b);
	const mid = sorted.length / 2;
	return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[Math.floor(mid)];
}

/**
 * Runs `ITERATIONS` paired iterations: one bare node and one hook call back to back, the order
 * alternating so neither side always runs first. `callHook` receives the iteration index.
 */
async function runPhase({
	name,
	budget,
	callHook,
}: {
	name: string;
	budget: number;
	callHook: (iteration: number) => Promise<number>;
}): Promise<Phase> {
	const phase: Phase = { name, bare: [], hook: [], differences: [], budget };
	for (let i = 0; i < ITERATIONS; i++) {
		let bare: number;
		let hook: number;
		if (i % 2 === 0) {
			bare = await timeBare();
			hook = await callHook(i);
		} else {
			hook = await callHook(i);
			bare = await timeBare();
		}
		phase.bare.push(bare);
		phase.hook.push(hook);
		phase.differences.push(hook - bare);
	}
	return phase;
}

function formatTable(phases: Phase[]): string {
	const cell = (value: number) => value.toFixed(0).padStart(10);
	const header = `${"phase (ms)".padEnd(40)}${"bare p50".padStart(10)}${"bare p95".padStart(10)}${"hook p50".padStart(10)}${"hook p95".padStart(10)}${"diff med".padStart(10)}${"diff p95".padStart(10)}`;
	const rows = phases.map(
		(phase) =>
			`${phase.name.padEnd(40)}${cell(median(phase.bare))}${cell(percentile({ samples: phase.bare, p: 0.95 }))}${cell(median(phase.hook))}${cell(percentile({ samples: phase.hook, p: 0.95 }))}${cell(median(phase.differences))}${cell(percentile({ samples: phase.differences, p: 0.95 }))}`,
	);
	return [`\nhook speed (${ITERATIONS} paired iterations per phase, ${process.platform}, node ${process.version})`, header, ...rows, ""].join("\n");
}

/** Every phase must be quiet enough to judge, under the hook's deadline and within its budget. */
function assertPhases(phases: Phase[]): void {
	for (const phase of phases) {
		const bareP50 = median(phase.bare);
		const bareP95 = percentile({ samples: phase.bare, p: 0.95 });
		expect(
			bareP95 <= NOISE_RATIO * bareP50,
			`inconclusive: machine too noisy (bare p50 ${bareP50.toFixed(0)} ms, p95 ${bareP95.toFixed(0)} ms); rerun on an idle machine`,
		).toBe(true);
		expect(Math.max(...phase.hook), `${phase.name}: a hook run exceeded the ${DEADLINE_MS} ms deadline`).toBeLessThan(DEADLINE_MS);
		expect(median(phase.differences), `${phase.name}: median overhead over a paired bare node start`).toBeLessThanOrEqual(phase.budget);
	}
}

/** A TCP port that was free a moment ago: bind on 0, read it, close. */
function freePort(): Promise<number> {
	return new Promise((done, fail) => {
		const probe = createServer();
		probe.once("error", fail);
		probe.listen(0, "127.0.0.1", () => {
			const { port } = probe.address() as { port: number };
			probe.close(() => done(port));
		});
	});
}

/** A stub observer: answers every ping 204 and has a live record at the root's `observer.json`, so no hook launches the page. */
async function startStub(): Promise<{ stop: () => Promise<void>; pings: () => number }> {
	let pings = 0;
	const server: Server = createHttpServer((request, response) => {
		pings += 1;
		request.resume();
		response.writeHead(204).end();
	});
	await new Promise<void>((done, fail) => {
		server.once("error", fail);
		server.listen(0, "127.0.0.1", () => done());
	});
	const { port } = server.address() as { port: number };
	const { root, observerFile } = resolveRoot();
	await mkdir(root, { recursive: true });
	await writeFile(
		observerFile,
		JSON.stringify({ address: `http://127.0.0.1:${port}`, token: "speed-stub", pid: process.pid, version: "0.0.0-stub", port }),
	);
	return {
		pings: () => pings,
		stop: async () => {
			await rm(observerFile, { force: true });
			await new Promise<void>((done) => server.close(() => done()));
		},
	};
}

function sleep(ms: number): Promise<void> {
	return new Promise((done) => setTimeout(done, ms));
}

/**
 * Finds the `view` process a hook launched through the root's `observer.json`, kills it and removes the
 * record. Fails when no record shows up in time (the hook did not launch the page) or the process
 * outlives the kill.
 */
async function reapLaunched(): Promise<void> {
	const { observerFile } = resolveRoot();
	const give = Date.now() + LAUNCH_WAIT_MS;
	let record = await readObserverRecord({ observerFile });
	while (record === null && Date.now() < give) {
		await sleep(LAUNCH_POLL_MS);
		record = await readObserverRecord({ observerFile });
	}
	if (record === null) throw new Error(`no observer record appeared within ${LAUNCH_WAIT_MS} ms: the hook did not launch the observer`);
	if (record.pid === process.pid) throw new Error("the launch phase found this process's own observer record");

	process.kill(record.pid);
	const dead = Date.now() + LAUNCH_WAIT_MS;
	while (isProcessRunning(record.pid) && Date.now() < dead) await sleep(LAUNCH_POLL_MS);
	await rm(observerFile, { force: true });
	if (isProcessRunning(record.pid)) throw new Error(`the launched observer (pid ${record.pid}) is still running after a kill`);
}

/** Kills any observer a phase left in the current root (never this process) and removes its record. */
async function sweepLaunched(): Promise<void> {
	const { observerFile } = resolveRoot();
	const record = await readObserverRecord({ observerFile });
	if (record !== null && record.pid !== process.pid) {
		try {
			process.kill(record.pid);
		} catch {
			// Already gone.
		}
		await rm(observerFile, { force: true });
	}
}

/** Runs `work` against a fresh temp app-data root, sweeps any observer it launched, then restores the shared root and removes the temp one. */
async function inFreshHome<T>(work: () => Promise<T>): Promise<T> {
	const parent = await mkdtemp(path.join(tmpdir(), "aide-speed-phase-"));
	useHome(path.join(parent, "aidemd"));
	try {
		return await work();
	} finally {
		await sweepLaunched();
		useHome(path.join(appData, "aidemd"));
		await rm(parent, { recursive: true, force: true });
	}
}

describe.skipIf(process.env.AIDE_MEASURE_HOOK !== "1")("hook speed budget (brief commitment #103)", () => {
	beforeAll(async () => {
		if (!existsSync(ENTRY)) throw new Error(`${ENTRY} is missing: run \`npm run build\` before the speed test.`);
		appData = await mkdtemp(path.join(tmpdir(), "aide-speed-appdata-"));
		projectRoot = await mkdtemp(path.join(tmpdir(), "aide-speed-project-"));
		saved.AIDEMD_HOME = process.env.AIDEMD_HOME;
		launchPort = await freePort();
		useHome(path.join(appData, "aidemd"));
		presenceFile = resolvePresenceFile({ projectKey: resolve({ projectRoot }).projectKey, claudeSessionId: CLAUDE });
	});

	afterAll(async () => {
		await sweepLaunched().catch(() => undefined);
		await stopObserver?.();
		for (const [name, value] of Object.entries(saved)) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
		await rm(appData, { recursive: true, force: true });
		await rm(projectRoot, { recursive: true, force: true });
	});

	it("loads no undici, worker_threads or web readable streams when the built hook is imported", async () => {
		const printed = await captureChild([
			"--input-type=module",
			"-e",
			`await import(${JSON.stringify(pathToFileURL(HOOK_MODULE).href)});` +
				`for (const name of process.moduleLoadList) if (/undici|worker_threads|internal\\/webstreams\\/readablestream/.test(name)) console.log(name);`,
		]);
		const loaded = printed.split("\n").filter((line) => HEAVY_MODULES.test(line));

		expect(
			loaded,
			"importing dist/cli/hook/index.js loaded builtins that cost every one-shot hook process: find the new static import (a dependency, or node:http as an ESM import) and load it with createRequire or drop it",
		).toEqual([]);
	}, 60_000);

	it("resolves nothing under node_modules/zod when the built hook is imported (brief commitment #150)", async () => {
		const printed = await captureChild([
			"--input-type=module",
			"-e",
			`import { registerHooks } from "node:module";` +
				`registerHooks({ resolve(specifier, context, nextResolve) {` +
				`const result = nextResolve(specifier, context);` +
				`if (result.url.includes("/node_modules/zod/")) console.log(result.url);` +
				`return result; } });` +
				`await import(${JSON.stringify(pathToFileURL(HOOK_MODULE).href)});`,
		]);
		const resolved = printed.split("\n").filter((line) => line.includes("/node_modules/zod/"));

		expect(
			resolved,
			"importing dist/cli/hook/index.js resolved zod: the hook path is zod-free (brief #150); find the new import (including one the build or tsc-alias added) and hand-write the contract instead",
		).toEqual([]);
	}, 60_000);

	it("keeps the median overhead over a paired bare node start within budget", async () => {
		// A stub that answers stands in for "no page to disturb": an unanswered ping would launch a real observer.
		const stub = await startStub();
		const stoppedSeedAt = await seed();
		const stoppedQuiet = await runPhase({
			name: "(b) stub observer, quiet call",
			budget: QUIET_BUDGET_MS,
			callHook: () => timeHook(),
		});
		const stoppedAfterAt = await storedAt();
		await stub.stop();

		const started = await startObserver({ port: await freePort() });
		if (started.outcome !== "started") throw new Error(`The test observer did not start: ${JSON.stringify(started)}`);
		stopObserver = started.stop;

		const runningSeedAt = await seed();
		const runningQuiet = await runPhase({
			name: "(c) observer running, quiet call",
			budget: QUIET_BUDGET_MS,
			callHook: () => timeHook(),
		});
		const runningAfterAt = await storedAt();

		let previousAt = runningAfterAt;
		let movedEveryRun = true;
		const runningRefresh = await runPhase({
			name: "(d) observer running, refreshing call",
			budget: REFRESHING_BUDGET_MS,
			callHook: async (iteration) => {
				const elapsed = await timeHook({ hook_event_name: iteration % 2 === 0 ? "Stop" : "PostToolUse" });
				const at = await storedAt();
				if (at === previousAt) movedEveryRun = false;
				previousAt = at;
				return elapsed;
			},
		});

		const phases = [stoppedQuiet, runningQuiet, runningRefresh];
		process.stdout.write(formatTable(phases));

		expect(stoppedAfterAt).toBe(stoppedSeedAt);
		expect(runningAfterAt).toBe(runningSeedAt);
		expect(movedEveryRun).toBe(true);

		assertPhases(phases);
	}, 600_000);

	it("keeps the conversation-log paths within budget: open, close, reopen, open-log fast path, launch, /clear join", async () => {
		const projectKey = () => resolve({ projectRoot }).projectKey;
		const start = (id: string, claudePid?: number) => timeSessionHook({ event: "SessionStart", id, extra: { source: "startup" }, claudePid });
		const end = (id: string) => timeSessionHook({ event: "SessionEnd", id, extra: { reason: "prompt_input_exit" } });
		const prompt = (id: string) => timeSessionHook({ event: "UserPromptSubmit", id, extra: { prompt: "speed" } });

		const open = await inFreshHome(async () => {
			const stub = await startStub();
			try {
				const phase = await runPhase({
					name: "(a) SessionStart, log created",
					budget: REFRESHING_BUDGET_MS,
					callHook: (i) => start(`speed-a-${i}`),
				});
				expect(existsSyncIndex(projectKey()), "(a) wrote no status index").toBe(true);
				expect(await resolveLogId({ projectKey: projectKey(), claudeSessionId: `speed-a-${ITERATIONS - 1}` })).not.toBeNull();
				expect(stub.pings(), "(a) never pinged the stub observer").toBeGreaterThan(0);
				return phase;
			} finally {
				await stub.stop();
			}
		});

		const close = await inFreshHome(async () => {
			const stub = await startStub();
			try {
				return await runPhase({
					name: "(b) SessionEnd, closes an open log",
					budget: REFRESHING_BUDGET_MS,
					callHook: async (i) => {
						await start(`speed-b-${i}`);
						return end(`speed-b-${i}`);
					},
				});
			} finally {
				await stub.stop();
			}
		});

		const reopen = await inFreshHome(async () => {
			const stub = await startStub();
			try {
				return await runPhase({
					name: "(c) UserPromptSubmit, reopens a log",
					budget: REFRESHING_BUDGET_MS,
					callHook: async (i) => {
						await start(`speed-c-${i}`);
						await end(`speed-c-${i}`);
						return prompt(`speed-c-${i}`);
					},
				});
			} finally {
				await stub.stop();
			}
		});

		const fast = await inFreshHome(async () => {
			const stub = await startStub();
			try {
				return await runPhase({
					name: "(d) UserPromptSubmit, open log",
					budget: QUIET_BUDGET_MS,
					callHook: async (i) => {
						await start(`speed-d-${i}`);
						return prompt(`speed-d-${i}`);
					},
				});
			} finally {
				await stub.stop();
			}
		});

		const launch = await inFreshHome(() =>
			runPhase({
				name: "(e) SessionStart, no observer: launch",
				budget: REFRESHING_BUDGET_MS,
				callHook: async (i) => {
					const elapsed = await start(`speed-e-${i}`);
					await reapLaunched();
					return elapsed;
				},
			}),
		);

		const clear = await inFreshHome(async () => {
			// 200 presence files, written in this process before any observer record exists, so none of these pings goes anywhere.
			for (let k = 0; k < BULK_PRESENCE_FILES; k++) {
				await touchPresence({
					projectRoot,
					claudeSessionId: `speed-f-bulk-${k}`,
					hookEvent: "PostToolUse",
					state: "working",
					at: new Date().toISOString(),
					claudePid: 50_000 + k,
				});
			}
			const stub = await startStub();
			try {
				const pidOf = (i: number) => 90_000 + i;
				const phase = await runPhase({
					name: "(f) SessionStart clear, 200 presences",
					budget: REFRESHING_BUDGET_MS,
					callHook: async (i) => {
						await start(`speed-f-old-${i}`, pidOf(i));
						return timeSessionHook({ event: "SessionStart", id: `speed-f-new-${i}`, extra: { source: "clear" }, claudePid: pidOf(i) });
					},
				});
				const last = ITERATIONS - 1;
				const oldLog = await resolveLogId({ projectKey: projectKey(), claudeSessionId: `speed-f-old-${last}` });
				const newLog = await resolveLogId({ projectKey: projectKey(), claudeSessionId: `speed-f-new-${last}` });
				expect(newLog, "(f) the /clear did not join the new id to the old id's log").toBe(oldLog);
				return phase;
			} finally {
				await stub.stop();
			}
		});

		const phases = [open, close, reopen, fast, launch, clear];
		process.stdout.write(formatTable(phases));
		assertPhases(phases);
	}, 1_800_000);
});

/** Whether the project's status index file exists in the current root. */
function existsSyncIndex(projectKey: string): boolean {
	return existsSync(resolveStatusIndex({ projectKey }));
}
