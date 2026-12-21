#!/usr/bin/env node
// Pre-release end-to-end check for @aidemd-mcp/aidemd-mcp.
//
// Packs exactly what `npm publish` would ship, installs it into a throwaway npm
// prefix, and exercises it in a fresh project with every per-user AIDE runtime
// file redirected to a temp app-data root. Never touches the real global npm
// install, the real observer, the real per-user app data or the real brain.
//
//   node .claude/skills/release-check/run.mjs [--keep] [--skip-build] [--no-claude]
//
// --keep        leave the temp root on disk (its path is always printed)
// --skip-build  reuse the current dist/ instead of running `npm run build`
// --no-claude   skip the headless `claude -p` runs (the simulated-agent checks still run)
//
// Dev tooling only: not part of the published package.

import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { createServer as createNetServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, parse as parsePath, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

const ARGS = new Set(process.argv.slice(2));
const KEEP = ARGS.has("--keep");
const SKIP_BUILD = ARGS.has("--skip-build");
const NO_CLAUDE = ARGS.has("--no-claude");
// --boot-only runs only what the boot matrix needs (build, install, wiring, the claude preflight,
// the bm.* scenarios) and the real-setup check; every other check is skipped.
const BOOT_ONLY = ARGS.has("--boot-only");
const BOOT_ONLY_KEEP = ["1.", "2.", "3.", "6h.preflight", "bm.", "9.real"];

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const STAMP = new Date().toISOString().replace(/[:.]/g, "-");
// The long form of the temp folder: a Windows runner's TEMP is an 8.3 short path (RUNNER~1), which
// would never match the long paths that PATH lookups and npm report back.
const ROOT = join(realpathSync.native(tmpdir()), `aide-release-check-${STAMP}`);
const PREFIX = join(ROOT, "prefix");
const PACK_DIR = join(ROOT, "pack");
const AIDE_ROOT = join(ROOT, "aidemd-home"); // AIDEMD_HOME for every AIDE process the test starts
const VAULT = join(ROOT, "vault");
const PROJECT = join(ROOT, "rc-project");
const LOGS = join(ROOT, "logs");
const IS_WIN = process.platform === "win32";
const REAL_PORT = 24680;
const PKG = "@aidemd-mcp/aidemd-mcp";
// The package the upgrade check installs as the previous release. AIDE_RC_PREVIOUS_PKG overrides it
// (set it to @aidemd-mcp/aidemd to test an upgrade from a project made under the old name).
const PREV_PKG = process.env.AIDE_RC_PREVIOUS_PKG?.trim() || PKG;
// The most recent former name, which still owns the shared `aidemd-mcp` command where it is installed.
const FORMER_PKG = "@aidemd-mcp/aidemd";
const PKG_DIR = IS_WIN ? join(PREFIX, "node_modules", ...PKG.split("/")) : join(PREFIX, "lib", "node_modules", ...PKG.split("/"));
const PREFIX_BIN = IS_WIN ? PREFIX : join(PREFIX, "bin");
const ENTRY = join(PKG_DIR, "dist", "index.js");
const HEADLESS_TIMEOUT_MS = 10 * 60 * 1000;

for (const dir of [ROOT, PREFIX, PACK_DIR, AIDE_ROOT, VAULT, PROJECT, LOGS]) mkdirSync(dir, { recursive: true });

// The real per-user AIDE root, resolved the way the product does, from this shell's env:
// AIDEMD_HOME when set, non-empty and absolute (every OS); else Windows <home>\.aidemd;
// macOS ~/Library/Application Support/aidemd; elsewhere $XDG_STATE_HOME (absolute) or
// ~/.local/state, plus /aidemd. Captured before anything is overridden.
const REAL_HOME = IS_WIN ? process.env.USERPROFILE || homedir() : homedir();
const SHELL_AIDEMD_HOME = process.env.AIDEMD_HOME ?? "";
const REAL_AIDE_ROOT =
	SHELL_AIDEMD_HOME.trim() !== "" && isAbsolute(SHELL_AIDEMD_HOME)
		? SHELL_AIDEMD_HOME
		: IS_WIN
			? join(REAL_HOME, ".aidemd")
			: process.platform === "darwin"
				? join(REAL_HOME, "Library", "Application Support", "aidemd")
				: join(process.env.XDG_STATE_HOME && isAbsolute(process.env.XDG_STATE_HOME) ? process.env.XDG_STATE_HOME : join(REAL_HOME, ".local", "state"), "aidemd");
// Windows only: the root versions before AIDEMD_HOME used (%LOCALAPPDATA%\aidemd), as this shell sees it.
const REAL_LOCALAPPDATA = process.env.LOCALAPPDATA ?? "";
const REAL_LEGACY_ROOT = IS_WIN ? join(REAL_LOCALAPPDATA || join(REAL_HOME, "AppData", "Local"), "aidemd") : null;
const REAL_ROOTS = [
	["new", REAL_AIDE_ROOT],
	...(REAL_LEGACY_ROOT ? [["legacy", REAL_LEGACY_ROOT]] : []),
];

/** Env with the PATH key normalized (Windows env keys are case-insensitive, Node's copy is not). */
function withPath(base, pathValue) {
	const env = { ...base };
	for (const key of Object.keys(env)) if (key.toLowerCase() === "path") delete env[key];
	env[IS_WIN ? "Path" : "PATH"] = pathValue;
	return env;
}
function getPath(env) {
	const key = Object.keys(env).find((k) => k.toLowerCase() === "path");
	return key ? env[key] : "";
}

// The base env: the caller's env minus anything that would tie a child to the
// session that launched this script (a parent Claude Code session sets these).
const BASE_ENV = { ...process.env };
for (const key of ["CLAUDE_PROJECT_DIR", "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_SSE_PORT", "CLAUDE_PID", "CLAUDE_CODE_SESSION_ID", "AIDE_OBSERVER_PORT", "AIDEMD_HOME"]) {
	delete BASE_ENV[key];
}
// A CI runner's markers would make the product treat every child as a CI run (telemetry off, no
// notice), so the checks would see a different product from a user's machine. Strip them; the list
// mirrors src/service/telemetry/consent/shared/detectCi.
for (const key of ["CI", "GITHUB_ACTIONS", "GITLAB_CI", "BUILDKITE", "CIRCLECI", "TF_BUILD", "JENKINS_URL", "TEAMCITY_VERSION", "TRAVIS", "BITBUCKET_BUILD_NUMBER", "CODEBUILD_BUILD_ID"]) {
	delete BASE_ENV[key];
}

// Every AIDE / Claude process the test starts gets this env: AIDEMD_HOME at the
// temp AIDE root (the product uses it as the root itself on every OS, and never
// runs the legacy-root move while it is set), npm's global prefix at the temp prefix
// (so `npm root -g`, and any `npm i -g`, never reach the real global install),
// and the temp prefix's bin dir first on PATH.
const ISO_ENV = withPath(
	{
		...BASE_ENV,
		AIDEMD_HOME: AIDE_ROOT,
		npm_config_prefix: PREFIX,
		NPM_CONFIG_PREFIX: PREFIX,
	},
	[PREFIX_BIN, getPath(BASE_ENV)].join(IS_WIN ? ";" : ":"),
);

// Guard: the isolated AIDE root must be inside the temp root and never a real one.
if (!AIDE_ROOT.startsWith(ROOT) || REAL_ROOTS.some(([, r]) => resolve(AIDE_ROOT).toLowerCase() === resolve(r).toLowerCase())) {
	console.error(`Refusing to run: isolated AIDE root ${AIDE_ROOT} is not isolated from ${REAL_ROOTS.map(([, r]) => r).join(", ")}`);
	process.exit(2);
}

console.log(`release-check temp root: ${ROOT}`);

// ---------------------------------------------------------------------------
// Process helpers
// ---------------------------------------------------------------------------

/** Quote one argument for a shell command line (cmd.exe or sh). */
function q(arg) {
	const s = String(arg);
	if (s === "") return '""';
	if (/^[A-Za-z0-9_\-./:=@,+\\]+$/.test(s)) return s;
	return IS_WIN ? `"${s.replace(/"/g, '\\"')}"` : `'${s.replace(/'/g, "'\\''")}'`;
}

let logSeq = 0;
/**
 * Run a command to completion. `shell: true` (the default) runs the joined,
 * quoted command line through the platform shell so `.cmd` shims resolve.
 * stdout/stderr are saved under logs/ and returned.
 */
function run(cmd, args = [], { cwd = ROOT, env = ISO_ENV, input, timeout = 120_000, shell = true, label } = {}) {
	const started = Date.now();
	return new Promise((resolveRun) => {
		const child = shell
			? spawn([cmd, ...args.map(q)].join(" "), { cwd, env, shell: true, windowsHide: true })
			: spawn(cmd, args, { cwd, env, windowsHide: true });
		let stdout = "";
		let stderr = "";
		let timedOut = false;
		child.stdout.on("data", (d) => (stdout += d));
		child.stderr.on("data", (d) => (stderr += d));
		const timer = setTimeout(() => {
			timedOut = true;
			killTree(child.pid);
		}, timeout);
		child.on("error", (error) => {
			stderr += `\n[spawn error] ${error.message}`;
		});
		child.on("close", (code) => {
			clearTimeout(timer);
			const name = `${String(++logSeq).padStart(2, "0")}-${(label ?? cmd).replace(/[^A-Za-z0-9_.-]+/g, "_").slice(0, 50)}`;
			const logBase = join(LOGS, name);
			writeFileSync(`${logBase}.out.txt`, stdout);
			writeFileSync(`${logBase}.err.txt`, stderr);
			resolveRun({ code, stdout, stderr, timedOut, ms: Date.now() - started, log: `${logBase}.out.txt` });
		});
		if (input !== undefined) child.stdin.end(input);
		else child.stdin.end();
	});
}

function killTree(pid) {
	if (!pid) return;
	try {
		if (IS_WIN) spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
		else process.kill(pid, "SIGKILL");
	} catch {
		/* already gone */
	}
}

function pidAlive(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return e.code === "EPERM";
	}
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Minimal MCP stdio client (newline-delimited JSON-RPC)
// ---------------------------------------------------------------------------

const mcpChildren = new Set();

class McpClient {
	constructor(label, cwd = PROJECT, env = ISO_ENV) {
		this.label = label;
		this.cwd = cwd;
		this.env = env;
		this.nextId = 1;
		this.pending = new Map();
		this.buffer = "";
		this.stderr = "";
		this.transcript = [];
		// Every stdout line that is not a JSON-RPC message: the MCP stdio contract allows none.
		this.nonJson = [];
	}
	/** Launch the packed server exactly as the project's .mcp.json would, from the project dir. */
	async start() {
		// The .mcp.json entry is the bare `aidemd-mcp` command; on Windows that is a
		// .cmd shim around `node <prefix>/node_modules/@aidemd-mcp/aidemd-mcp/dist/index.js`.
		// The shim itself is checked in step 2; here the same entry script is run with
		// node directly so the process can be stopped cleanly.
		this.child = spawn(process.execPath, [ENTRY], { cwd: this.cwd, env: this.env, windowsHide: true });
		mcpChildren.add(this.child.pid);
		this.child.stdout.on("data", (d) => this.onData(d));
		this.child.stderr.on("data", (d) => (this.stderr += d));
		this.child.on("close", () => {
			for (const { reject } of this.pending.values()) reject(new Error(`${this.label}: server exited`));
			this.pending.clear();
		});
		const init = await this.request("initialize", {
			protocolVersion: "2025-03-26",
			capabilities: {},
			clientInfo: { name: "aide-release-check", version: "1.0.0" },
		});
		this.notify("notifications/initialized", {});
		return init;
	}
	onData(chunk) {
		this.buffer += chunk;
		let nl;
		while ((nl = this.buffer.indexOf("\n")) !== -1) {
			const line = this.buffer.slice(0, nl).trim();
			this.buffer = this.buffer.slice(nl + 1);
			if (!line) continue;
			let msg;
			try {
				msg = JSON.parse(line);
			} catch {
				this.nonJson.push(line);
				continue;
			}
			this.transcript.push({ dir: "in", msg });
			if (msg.id !== undefined && this.pending.has(msg.id)) {
				const { resolve: res, reject, timer } = this.pending.get(msg.id);
				clearTimeout(timer);
				this.pending.delete(msg.id);
				if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
				else res(msg.result);
			}
		}
	}
	send(msg) {
		this.transcript.push({ dir: "out", msg });
		this.child.stdin.write(JSON.stringify(msg) + "\n");
	}
	notify(method, params) {
		this.send({ jsonrpc: "2.0", method, params });
	}
	request(method, params, timeout = 60_000) {
		const id = this.nextId++;
		return new Promise((res, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`${this.label}: ${method} timed out`));
			}, timeout);
			this.pending.set(id, { resolve: res, reject, timer });
			this.send({ jsonrpc: "2.0", id, method, params });
		});
	}
	/** Call a tool; returns its text content joined. */
	async call(name, args = {}, timeout) {
		const result = await this.request("tools/call", { name, arguments: args }, timeout);
		const text = (result.content ?? []).map((c) => c.text ?? "").join("\n");
		return { text, isError: result.isError === true, raw: result };
	}
	async stop() {
		writeFileSync(join(LOGS, `mcp-${this.label}.jsonl`), this.transcript.map((t) => JSON.stringify(t)).join("\n"));
		writeFileSync(join(LOGS, `mcp-${this.label}.stderr.txt`), this.stderr);
		if (!this.child) return;
		try {
			this.child.stdin.end();
		} catch {
			/* ignore */
		}
		await sleep(300);
		killTree(this.child.pid);
		mcpChildren.delete(this.child.pid);
	}
}

// ---------------------------------------------------------------------------
// Filesystem helpers
// ---------------------------------------------------------------------------

function sha(text) {
	return createHash("sha256").update(text).digest("hex");
}
function readJson(path) {
	return JSON.parse(readFileSync(path, "utf8"));
}
/** path -> sha256 for every file under `dir`, skipping .git. */
function snapshot(dir) {
	const out = {};
	const walk = (d) => {
		for (const entry of readdirSync(d, { withFileTypes: true })) {
			if (entry.name === ".git") continue;
			const full = join(d, entry.name);
			if (entry.isDirectory()) walk(full);
			else out[relative(dir, full).split(sep).join("/")] = sha(readFileSync(full));
		}
	};
	walk(dir);
	return out;
}
function diffSnapshots(a, b) {
	const changes = [];
	for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
		if (a[k] !== b[k]) changes.push(`${a[k] === undefined ? "+" : b[k] === undefined ? "-" : "~"} ${k}`);
	}
	return changes;
}
function listFilesUnder(dir) {
	if (!existsSync(dir)) return [];
	const out = [];
	const walk = (d) => {
		for (const e of readdirSync(d, { withFileTypes: true })) {
			const full = join(d, e.name);
			if (e.isDirectory()) walk(full);
			else out.push(full);
		}
	};
	walk(dir);
	return out;
}

/** The project's runtime key, the same rule as src/util/runtimePaths/resolve/nameProjectFolder. */
function projectKeyOf(root) {
	const normalized = resolve(root);
	const name = normalized.split(sep).pop() || "project";
	const hashInput = IS_WIN ? normalized.toLowerCase() : normalized;
	return `${name}-${sha(hashInput).slice(0, 6)}`;
}
const PROJECT_KEY = projectKeyOf(PROJECT);
const presenceFile = (claudeId) => join(AIDE_ROOT, PROJECT_KEY, "presence", `${claudeId}.json`);
const logFile = (id) => join(AIDE_ROOT, PROJECT_KEY, "events", `${id}.jsonl`);
/** Every line of a session log, parsed; unreadable lines are skipped. */
function logLines(id) {
	const f = logFile(id);
	if (!existsSync(f)) return [];
	return readFileSync(f, "utf8")
		.split("\n")
		.filter(Boolean)
		.map((l) => {
			try {
				return JSON.parse(l);
			} catch {
				return null;
			}
		})
		.filter(Boolean);
}
/** The newest status line (started, closed or reopened) of a session log, in file order, or null. */
const newestStatus = (id) => logLines(id).filter((e) => ["started", "closed", "reopened"].includes(e.kind)).at(-1) ?? null;
const CLEAN = "clean: no other session of this project is open";
const observerFile = join(AIDE_ROOT, "observer.json");

// ---------------------------------------------------------------------------
// Check runner
// ---------------------------------------------------------------------------

const results = []; // { id, name, status, evidence, ms }
const byId = new Map();

async function check(id, name, deps, fn) {
	if (BOOT_ONLY && !BOOT_ONLY_KEEP.some((p) => id.startsWith(p))) {
		const r = { id, name, status: "SKIP", evidence: "skipped by --boot-only", ms: 0 };
		results.push(r);
		byId.set(id, r);
		return r;
	}
	const blocked = deps.filter((d) => byId.get(d)?.status !== "PASS");
	if (blocked.length > 0) {
		const r = { id, name, status: "SKIP", evidence: `depends on ${blocked.join(", ")}`, ms: 0 };
		results.push(r);
		byId.set(id, r);
		console.log(`  SKIP ${id} ${name} (${r.evidence})`);
		return r;
	}
	const started = Date.now();
	let r;
	try {
		const evidence = await fn();
		r = { id, name, status: "PASS", evidence: evidence ?? "", ms: Date.now() - started };
	} catch (error) {
		r = {
			id,
			name,
			status: error?.skip ? "SKIP" : "FAIL",
			evidence: error?.message ?? String(error),
			ms: Date.now() - started,
		};
	}
	results.push(r);
	byId.set(id, r);
	console.log(`  ${r.status} ${id} ${name}${r.status === "PASS" ? "" : ` -- ${r.evidence.split("\n")[0]}`}`);
	return r;
}
function assert(cond, message) {
	if (!cond) throw new Error(message);
}
function skip(message) {
	const e = new Error(message);
	e.skip = true;
	return e;
}

// ---------------------------------------------------------------------------
// Real-setup baseline (read-only)
// ---------------------------------------------------------------------------

function realBaseline() {
	const npmLs = spawnSync(`npm ls -g ${PKG} --depth=0`, { shell: true, env: withPath(BASE_ENV, getPath(BASE_ENV)), encoding: "utf8", windowsHide: true });
	// Each real root (new, and on Windows the legacy one): its observer.json and any test-project folders.
	const roots = {};
	for (const [name, dir] of REAL_ROOTS) {
		const file = join(dir, "observer.json");
		let observer = null;
		try {
			const text = readFileSync(file, "utf8");
			let pid = null;
			let port = null;
			try {
				const rec = JSON.parse(text);
				pid = rec.pid;
				port = rec.address ? Number(new URL(rec.address).port) : null;
			} catch {
				/* not JSON */
			}
			observer = { file, mtime: statSync(file).mtime.toISOString(), sha: sha(text).slice(0, 16), pid, port };
		} catch {
			/* missing or unreadable */
		}
		let entries = [];
		try {
			entries = readdirSync(dir).sort();
		} catch {
			/* no root */
		}
		roots[name] = { dir, observer, testFolders: entries.filter((n) => n.startsWith("rc-project")), entryCount: entries.length };
	}
	// The record the real observer is judged by: the new root's, else the legacy root's.
	const source = roots.new.observer ? "new" : roots.legacy?.observer ? "legacy" : null;
	const observer = source ? roots[source].observer : null;
	// The real observer may sit on any port of its list (24680 is only the first), so judge the
	// port its own record names; with no readable record, fall back to the first port.
	const realPort = observer?.port ?? REAL_PORT;
	let listenPid = null;
	const net = IS_WIN
		? spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8", windowsHide: true }).stdout ?? ""
		: "";
	for (const line of net.split(/\r?\n/)) {
		if (line.includes(`127.0.0.1:${realPort} `) && line.includes("LISTENING")) listenPid = Number(line.trim().split(/\s+/).pop());
	}
	return {
		npmLs: (npmLs.stdout ?? "").trim(),
		observer,
		observerSource: source,
		listenPid,
		realPort,
		roots,
	};
}

// ---------------------------------------------------------------------------
// Hook helper
// ---------------------------------------------------------------------------

/** Pipe one hook input into `aidemd-mcp hook` exactly as Claude Code would (through the shell, via PATH). */
function runHook(input, label) {
	return run("aidemd-mcp", ["hook"], {
		cwd: PROJECT,
		env: { ...ISO_ENV, CLAUDE_PROJECT_DIR: PROJECT },
		input: JSON.stringify(input),
		timeout: 15_000,
		label: `hook-${label}`,
	});
}
function hookInput(sessionId, event, extra = {}) {
	return {
		session_id: sessionId,
		transcript_path: join(ROOT, "transcripts", `${sessionId}.jsonl`),
		cwd: PROJECT,
		hook_event_name: event,
		...extra,
	};
}
function readPresence(claudeId) {
	const f = presenceFile(claudeId);
	return existsSync(f) ? readJson(f) : null;
}
const tagOf = (text) => /\[observer-session ([A-Za-z0-9][A-Za-z0-9._-]*)\]/.exec(text)?.[1] ?? null;
const linkOf = (text) => /(http:\/\/127\.0\.0\.1:\d+\/\S+)/.exec(text)?.[1] ?? null;
const portOf = (link) => Number(new URL(link).port);
/** The `outdated` array from an aide_info reply, or null when it has none. */
const outdatedOf = (text) => {
	const m = /"outdated"\s*:\s*(\[[^\]]*\])/.exec(text);
	try {
		return m ? JSON.parse(m[1]) : null;
	} catch {
		return null;
	}
};

// ---------------------------------------------------------------------------
// Headless Claude helpers
// ---------------------------------------------------------------------------

const ALLOWED_TOOLS = [
	"mcp__aide",
	"mcp__brain",
	"Skill",
	"Read",
	"Glob",
	"Grep",
	"Agent",
	"TodoWrite",
	"Bash(git status:*)",
	"Bash(git log:*)",
	"Bash(npm ls:*)",
].join(",");

function claudeArgs(format, { project = PROJECT, allowedTools = ALLOWED_TOOLS } = {}) {
	return [
		"-p",
		"--output-format",
		format,
		...(format === "stream-json" ? ["--verbose"] : []),
		"--strict-mcp-config",
		"--mcp-config",
		join(project, ".mcp.json"),
		"--setting-sources",
		"project,local",
		"--allowedTools",
		allowedTools,
	];
}

/**
 * Run `claude -p` with the prompt on stdin; returns the parsed stream plus run info. `cwd` is the
 * project it runs in (its own .mcp.json and settings), `resume` continues that conversation.
 */
async function runClaude(prompt, label, maxTurns = 40, { cwd = PROJECT, env = ISO_ENV, allowedTools = ALLOWED_TOOLS, resume } = {}) {
	const extra = resume ? ["--resume", resume] : [];
	const r = await run("claude", [...claudeArgs("stream-json", { project: cwd, allowedTools }), ...extra, "--max-turns", String(maxTurns)], {
		cwd,
		env,
		input: prompt,
		timeout: HEADLESS_TIMEOUT_MS,
		label: `claude-${label}`,
	});
	const transcriptPath = join(ROOT, `transcript-${label}.jsonl`);
	writeFileSync(transcriptPath, r.stdout);
	const events = [];
	for (const line of r.stdout.split(/\r?\n/)) {
		if (!line.trim()) continue;
		try {
			events.push(JSON.parse(line));
		} catch {
			/* non-JSON noise */
		}
	}
	const init = events.find((e) => e.type === "system" && e.subtype === "init");
	const final = events.find((e) => e.type === "result");
	const toolUses = [];
	const toolResults = new Map();
	for (const e of events) {
		const content = e.message?.content;
		if (!Array.isArray(content)) continue;
		for (const c of content) {
			if (e.type === "assistant" && c.type === "tool_use") toolUses.push({ id: c.id, name: c.name, input: c.input });
			if (e.type === "user" && c.type === "tool_result") {
				const text = Array.isArray(c.content) ? c.content.map((x) => x.text ?? "").join("\n") : String(c.content ?? "");
				toolResults.set(c.tool_use_id, text);
			}
		}
	}
	for (const t of toolUses) t.result = toolResults.get(t.id) ?? null;
	return { ...r, transcriptPath, events, init, final, toolUses, sessionId: init?.session_id ?? final?.session_id ?? null };
}
const short = (name) => String(name).split("__").pop();

// ---------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------

const t0 = Date.now();
const realBefore = realBaseline();
writeFileSync(join(ROOT, "real-baseline-before.json"), JSON.stringify(realBefore, null, 2));
console.log(
	`real baseline: observer pid ${realBefore.observer?.pid ?? "none"} (record ${realBefore.observer?.file ?? `none in ${REAL_ROOTS.map(([, r]) => r).join(" or ")}`}, ${realBefore.observerSource ?? "no"} root), port ${realBefore.realPort} listener pid ${realBefore.listenPid ?? "none"}`,
);
if (realBefore.listenPid && !realBefore.observer) {
	console.log(`  WARNING: port ${realBefore.realPort} is listening but the real observer record was not readable; check 9.real will FAIL.`);
}

let packedVersion = null;
let tgz = null;
const state = {}; // links, ids, etc. shared between steps

// 1. Build and pack ----------------------------------------------------------
console.log("\n[1] build and pack");
await check("1.build", "npm run build", [], async () => {
	if (SKIP_BUILD) return "skipped by --skip-build (using existing dist/)";
	const r = await run("npm", ["run", "build"], { cwd: REPO, env: BASE_ENV, timeout: 600_000, label: "build" });
	assert(r.code === 0, `build exited ${r.code}; see ${r.log}`);
	return `exit 0 in ${r.ms} ms`;
});
await check("1.pack", "npm pack", ["1.build"], async () => {
	const r = await run("npm", ["pack", "--pack-destination", PACK_DIR, "--json"], { cwd: REPO, env: BASE_ENV, timeout: 300_000, label: "pack" });
	assert(r.code === 0, `npm pack exited ${r.code}; see ${r.log}`);
	const json = JSON.parse(r.stdout.slice(r.stdout.indexOf("[")));
	tgz = join(PACK_DIR, json[0].filename);
	packedVersion = json[0].version;
	assert(existsSync(tgz), `tarball missing at ${tgz}`);
	const files = json[0].files.map((f) => f.path);
	writeFileSync(join(ROOT, "pack-files.txt"), files.join("\n"));
	assert(files.includes("dist/index.js"), "dist/index.js not in the tarball");
	assert(!files.some((f) => f === ".aide/versions.json"), ".aide/versions.json shipped (excluded in package.json files)");
	return `${json[0].filename} v${packedVersion}, ${files.length} files (list: ${join(ROOT, "pack-files.txt")})`;
});

// 2. Install into the temp prefix --------------------------------------------
console.log("\n[2] install into temp prefix");
await check("2.install", "npm install -g <tgz> --prefix <tmp>", ["1.pack"], async () => {
	// No LOCALAPPDATA override here: npm's cache lives there, and this is npm, not AIDE.
	const r = await run("npm", ["install", "-g", tgz, "--prefix", PREFIX], { cwd: ROOT, env: BASE_ENV, timeout: 600_000, label: "install" });
	assert(r.code === 0, `npm install exited ${r.code}; see ${r.log}`);
	const installed = readJson(join(PKG_DIR, "package.json")).version;
	assert(installed === packedVersion, `installed ${installed} != packed ${packedVersion}`);
	return `${PKG}@${installed} in ${PKG_DIR}`;
});
await check("2.resolve", "aidemd-mcp resolves to the temp prefix", ["2.install"], async () => {
	const where = IS_WIN
		? await run("where", ["aidemd-mcp"], { label: "where-aidemd-mcp" })
		: await run("command", ["-v", "aidemd-mcp"], { label: "which-aidemd-mcp" });
	const first = where.stdout.split(/\r?\n/).find((l) => l.trim()) ?? "";
	assert(first.toLowerCase().startsWith(PREFIX_BIN.toLowerCase()), `first aidemd-mcp on PATH is ${first}, not under ${PREFIX_BIN}`);
	const help = await run("aidemd-mcp", ["sync", "--help"], { label: "sync-help" });
	assert(help.code === 2 && help.stdout.startsWith("Usage:"), `\`aidemd-mcp sync --help\` exited ${help.code}: ${help.stdout.slice(0, 80)}`);
	const npmRoot = await run("npm", ["root", "-g"], { label: "npm-root-g" });
	assert(npmRoot.stdout.trim().toLowerCase().startsWith(PREFIX.toLowerCase()), `npm root -g under ISO env is ${npmRoot.stdout.trim()}`);
	return `${first}; npm root -g -> ${npmRoot.stdout.trim()}`;
});
await check("2.version", "aide_info serverVersion equals packed", ["2.resolve"], async () => {
	// A throwaway cwd: just asking the server its version.
	const probeDir = join(ROOT, "version-probe");
	mkdirSync(probeDir, { recursive: true });
	const client = new McpClient("version-probe", probeDir);
	try {
		const init = await client.start();
		state.serverInfoVersion = init.serverInfo?.version ?? null;
		const info = await client.call("aide_info", {}, 90_000);
		writeFileSync(join(LOGS, "aide_info-probe.txt"), info.text);
		const infoVersion = JSON.parse(info.text).serverVersion;
		assert(infoVersion === packedVersion, `aide_info serverVersion ${infoVersion} != ${packedVersion}`);
		return `aide_info serverVersion ${infoVersion}`;
	} finally {
		await client.stop();
	}
});
await check("2.serverInfo", "MCP initialize serverInfo.version equals packed", ["2.version"], async () => {
	// The version MCP clients see in the initialize handshake (src/startServer).
	assert(state.serverInfoVersion === packedVersion, `initialize serverInfo.version is ${state.serverInfoVersion}, package is ${packedVersion}`);
	return `serverInfo.version ${state.serverInfoVersion}`;
});

// 3. Test project --------------------------------------------------------------
console.log("\n[3] test project");
function seedProject(dir) {
	mkdirSync(dir, { recursive: true });
	spawnSync("git", ["init", "-q"], { cwd: dir, windowsHide: true });
	writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "rc-project", version: "0.0.0", private: true }, null, 2) + "\n");
	writeFileSync(join(dir, "CLAUDE.md"), "# rc-project\n\nThrowaway project for the AIDE release check.\n");
}
await check("3.init", "aidemd-mcp init --brain obsidian", ["2.resolve"], async () => {
	seedProject(PROJECT);
	const r = await run("aidemd-mcp", ["init", "--brain", "obsidian"], { cwd: PROJECT, label: "init-1", timeout: 180_000 });
	writeFileSync(join(ROOT, "init-1.txt"), r.stdout + r.stderr);
	assert(r.code === 0, `init exited ${r.code}; see ${r.log}`);
	assert(!r.stdout.includes(`Installing ${PKG} globally`), "init tried a global install (temp prefix not seen as installed)");
	return `exit 0; log ${join(ROOT, "init-1.txt")}`;
});
/**
 * Wire a project's brain to a vault the way the brain config flow does: fill the bare-dash YAML null
 * slot (the last entry under mcpServerConfig.args) with the vault path and the kanban field's path with
 * the vault's kanban folder, then run `aidemd-mcp sync`. Returns sync's result.
 */
async function wireBrain(project, vault, { env = ISO_ENV, label = "sync" } = {}) {
	const brainAide = join(project, ".aide", "config", "brain.aide");
	// The unwired slot is the bare-dash YAML null entry under mcpServerConfig.args
	// (the last one), exactly what the brain config flow fills.
	const lines = readFileSync(brainAide, "utf8").split("\n");
	const argsAt = lines.findIndex((l) => /^\s+args:\s*\r?$/.test(l));
	assert(argsAt !== -1, "no mcpServerConfig.args in brain.aide");
	let slot = -1;
	for (let i = argsAt + 1; i < lines.length && /^\s+-/.test(lines[i]); i++) if (/^\s+-\s*\r?$/.test(lines[i])) slot = i;
	assert(slot !== -1, "no YAML null slot under mcpServerConfig.args");
	const cr = lines[slot].endsWith("\r") ? "\r" : "";
	lines[slot] = lines[slot].replace(/-\s*\r?$/, `- ${JSON.stringify(vault)}${cr}`);
	// The board is read from the kanban field's path (the vault path joined with "kanban"),
	// exactly what the brain config flow fills; sessions report no brain folder.
	const kanbanAt = lines.findIndex((l) => /^kanban:\s*\r?$/.test(l));
	assert(kanbanAt !== -1, "no kanban field in the scaffolded brain.aide");
	let pathAt = -1;
	for (let i = kanbanAt + 1; i < lines.length && /^\s+\S/.test(lines[i]); i++) {
		if (/^\s+path:/.test(lines[i])) {
			pathAt = i;
			break;
		}
	}
	assert(pathAt !== -1, "no kanban field in the scaffolded brain.aide");
	const pathCr = lines[pathAt].endsWith("\r") ? "\r" : "";
	lines[pathAt] = `  path: ${JSON.stringify(join(vault, "kanban"))}${pathCr}`;
	writeFileSync(brainAide, lines.join("\n"));
	return run("aidemd-mcp", ["sync"], { cwd: project, env, label });
}
await check("3.wire", "brain wired to temp vault + sync + kanban tag", ["3.init"], async () => {
	// A board with an active sprint (inside the temp ROOT only): one task on the sprint's board, one in the
	// backlog that the board must not show, and a broken note that must be listed as unreadable.
	const seedBoard = (rel, text) => {
		const path = join(VAULT, "kanban", "release-check", ...rel.split("/"));
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, text);
	};
	seedBoard("sprints/rc-sprint.md", "---\ngoal: Check the release\nstart: 2026-12-01\nend: 2026-12-14\nstatus: active\n---\n# rc-sprint\n");
	seedBoard("board/todo/release-check-task.md", "---\ntitle: Release check task\npriority: p2\nsprint: rc-sprint\n---\n# Release check task\n");
	seedBoard("backlog/release-check-backlog-task.md", "---\ntitle: Backlog task\npriority: p2\n---\n# Backlog task\n");
	seedBoard("board/todo/release-check-broken-task.md", "---\ntitle: Broken: the note has an extra colon\nsprint: rc-sprint\n---\n# Broken\n");
	const r = await wireBrain(PROJECT, VAULT);
	assert(r.code === 0, `sync exited ${r.code}: ${r.stdout}${r.stderr}`);
	const claudeMd = join(PROJECT, "CLAUDE.md");
	writeFileSync(claudeMd, readFileSync(claudeMd, "utf8").replace(/\s*$/, "\n\n## Kanban\n\nKanban project tag: release-check\n"));
	const mcp = readJson(join(PROJECT, ".mcp.json"));
	const brainArgs = mcp.mcpServers?.brain?.args ?? [];
	assert(brainArgs[brainArgs.length - 1] === VAULT, `brain args end with ${brainArgs[brainArgs.length - 1]}, not the temp vault`);
	return `sync: ${r.stdout.trim().split(/\r?\n/).pop()}`;
});
await check("3.assert", ".mcp.json, hooks and observer skill installed", ["3.init"], async () => {
	const mcp = readJson(join(PROJECT, ".mcp.json"));
	assert(mcp.mcpServers?.aide?.command === "aidemd-mcp", `aide entry: ${JSON.stringify(mcp.mcpServers?.aide)}`);
	assert(mcp.mcpServers?.brain, "no brain entry in .mcp.json (wiring step failed?)");
	// Hooks live only in the per-machine local file, running the installed entry directly with node.
	assert(!existsSync(join(PROJECT, ".claude", "settings.json")), ".claude/settings.json was written (hooks belong in settings.local.json)");
	const settings = readJson(join(PROJECT, ".claude", "settings.local.json"));
	const command = `node "${join(PKG_DIR, "dist", "index.js").split(sep).join("/")}" hook`;
	const events = ["SessionStart", "UserPromptSubmit", "PostToolUse", "Stop", "SessionEnd"];
	const aideHooks = (ev) => (settings.hooks?.[ev] ?? []).flatMap((g) => g.hooks ?? []).filter((h) => h.type === "command" && h.command.endsWith(" hook"));
	const wired = events.filter((ev) => aideHooks(ev).length === 1 && aideHooks(ev)[0].command === command);
	assert(wired.length === 5, `hook events wired with ${command}: ${wired.join(", ")}; got ${JSON.stringify(settings.hooks)}`);
	assert(aideHooks("SessionEnd")[0].timeout === 10, `SessionEnd timeout is ${aideHooks("SessionEnd")[0].timeout}, expected 10`);
	// Kept out of git by the project's own .gitignore, whatever this machine's global excludes say.
	const gitignore = existsSync(join(PROJECT, ".gitignore")) ? readFileSync(join(PROJECT, ".gitignore"), "utf8") : "";
	const listed = gitignore.split(/\r?\n/).filter((l) => l.trim() === ".claude/settings.local.json").length;
	assert(listed === 1, `.claude/settings.local.json is listed ${listed} time(s) in the project .gitignore, expected 1`);
	assert(existsSync(join(PROJECT, ".claude", "skills", "aide-observer", "SKILL.md")), "aide-observer skill missing");
	return `aide=${JSON.stringify(mcp.mcpServers.aide)}; brain=${mcp.mcpServers.brain.command}; hooks (local, node, SessionEnd 10 s): ${wired.join(", ")}`;
});
await check("3.idempotent", "init run twice changes nothing", ["3.wire"], async () => {
	const before = snapshot(PROJECT);
	const r = await run("aidemd-mcp", ["init", "--brain", "obsidian"], { cwd: PROJECT, label: "init-2", timeout: 180_000 });
	writeFileSync(join(ROOT, "init-2.txt"), r.stdout + r.stderr);
	assert(r.code === 0, `second init exited ${r.code}`);
	const changes = diffSnapshots(before, snapshot(PROJECT));
	assert(changes.length === 0, `second init changed:\n${changes.join("\n")}`);
	assert(!/\[created\]/.test(r.stdout), "second init reported [created] lines");
	return `0 files changed across ${Object.keys(before).length} files`;
});

// 4. Existing settings files ---------------------------------------------------
console.log("\n[4] init against existing settings files");
await check("4.merge", "user's own settings.json left byte-identical; hooks land in settings.local.json", ["2.resolve"], async () => {
	const dir = join(ROOT, "rc-project-settings");
	seedProject(dir);
	mkdirSync(join(dir, ".claude"), { recursive: true });
	const original =
		"{\n" +
		"  // the user's own comment\n" +
		'  "permissions": { "allow": ["Bash(ls:*)"] },\n' +
		'  "hooks": {\n' +
		'    "Stop": [{ "hooks": [{ "type": "command", "command": "echo user-hook" }] }]\n' +
		"  },\n" +
		'  "model": "sonnet"\n' +
		"}\n";
	writeFileSync(join(dir, ".claude", "settings.json"), original);
	const r = await run("aidemd-mcp", ["init", "--brain", "obsidian"], { cwd: dir, label: "init-existing", timeout: 180_000 });
	writeFileSync(join(ROOT, "init-existing.txt"), r.stdout + r.stderr);
	assert(r.code === 0, `init exited ${r.code}`);
	const after = readFileSync(join(dir, ".claude", "settings.json"), "utf8");
	assert(after === original, "settings.json bytes changed");
	assert(existsSync(join(dir, ".claude", "settings.local.json")), "no .claude/settings.local.json written");
	return `settings.json byte-identical; settings.local.json written; log ${join(ROOT, "init-existing.txt")}`;
});
await check("4.boot", "old AIDE hooks in settings.json: init defers to an AIDE upgrade and aide_info lists `hooks`", ["2.resolve"], async () => {
	// The /aide boot offers an AIDE upgrade only when `outdated` is non-empty, so a
	// project whose hooks were deferred must see `hooks` there.
	const dir = join(ROOT, "rc-project-old-hooks");
	seedProject(dir);
	mkdirSync(join(dir, ".claude"), { recursive: true });
	const old = JSON.stringify({ model: "sonnet", hooks: { Stop: [{ hooks: [{ type: "command", command: "aidemd-mcp hook" }] }] } }, null, 2) + "\n";
	writeFileSync(join(dir, ".claude", "settings.json"), old);
	const r = await run("aidemd-mcp", ["init", "--brain", "obsidian"], { cwd: dir, label: "init-old-hooks", timeout: 180_000 });
	writeFileSync(join(ROOT, "init-old-hooks.txt"), r.stdout + r.stderr);
	assert(r.code === 0, `init exited ${r.code}`);
	assert(readFileSync(join(dir, ".claude", "settings.json"), "utf8") === old, "init changed the shared settings.json (it should defer to an AIDE upgrade)");
	assert(/run \/aide and ask it to upgrade AIDE, then confirm the hooks category/.test(r.stdout), "no AIDE upgrade hooks follow-up line");
	assert(!/\/aide:[a-z]/.test(r.stdout + r.stderr), "init names a retired /aide:* command");
	const client = new McpClient("boot-hooks", dir);
	try {
		await client.start();
		const info = await client.call("aide_info", {}, 90_000);
		writeFileSync(join(LOGS, "aide_info-hooks-deferred.txt"), info.text);
		const outdated = outdatedOf(info.text);
		assert(outdated, `no outdated array in aide_info; see ${join(LOGS, "aide_info-hooks-deferred.txt")}`);
		assert(outdated.includes("hooks"), `outdated is ${JSON.stringify(outdated)}, expected it to include "hooks"`);
		return `outdated ${JSON.stringify(outdated)}`;
	} finally {
		await client.stop();
	}
});
await check("4.malformed", "malformed settings.json -> [skipped-malformed]", ["2.resolve"], async () => {
	const dir = join(ROOT, "rc-project-malformed");
	seedProject(dir);
	mkdirSync(join(dir, ".claude"), { recursive: true });
	const original = '{ "hooks": { "Stop": [ \n';
	writeFileSync(join(dir, ".claude", "settings.json"), original);
	const r = await run("aidemd-mcp", ["init", "--brain", "obsidian"], { cwd: dir, label: "init-malformed", timeout: 180_000 });
	writeFileSync(join(ROOT, "init-malformed.txt"), r.stdout + r.stderr);
	assert(r.code === 0, `init exited ${r.code}`);
	assert(readFileSync(join(dir, ".claude", "settings.json"), "utf8") === original, "malformed settings.json was changed");
	assert(/\[skipped-malformed\][^\n]*settings\.json/.test(r.stdout), "no [skipped-malformed] line for .claude/settings.json");
	assert(/settings\.json is not valid JSON/.test(r.stdout), "no malformed-hooks deferred line");
	return `left unchanged; [skipped-malformed] reported; log ${join(ROOT, "init-malformed.txt")}`;
});

// 5. Hook in situ ------------------------------------------------------------
console.log("\n[5] hook in situ");
await check("5.hook", "aidemd-mcp hook: silent, exit 0, presence and the session log only in the temp AIDE root", ["3.assert"], async () => {
	const before = snapshot(PROJECT);
	const id = `rc-hook-${randomUUID()}`;
	const steps = [
		["SessionStart", hookInput(id, "SessionStart", { source: "startup" }), "working"],
		[
			"PostToolUse",
			hookInput(id, "PostToolUse", {
				tool_name: "mcp__aide__aide_session_event",
				tool_input: { kind: "prompt", text: "hi" },
				tool_response: [{ type: "text", text: `recorded; ${CLEAN}; page: not running [observer-session ${id}]` }],
			}),
			"working",
		],
		["Stop", hookInput(id, "Stop", { stop_hook_active: false }), "waiting"],
		["SessionEnd", hookInput(id, "SessionEnd", { reason: "other" }), "ended"],
	];
	const notes = [];
	for (const [event, input, expectState] of steps) {
		const r = await runHook(input, event);
		assert(r.code === 0, `${event}: exit ${r.code}`);
		assert(r.stdout === "" && r.stderr === "", `${event}: output stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`);
		const p = readPresence(id);
		assert(p, `${event}: no presence file at ${presenceFile(id)}`);
		assert(p.state === expectState, `${event}: presence state ${p.state}, expected ${expectState}`);
		assert(p.sessionId === id, `${event}: presence linked to ${p.sessionId}, expected its own log ${id}`);
		notes.push(`${event}->${p.state} (${r.ms} ms)`);
	}
	const status = logLines(id).filter((e) => ["started", "closed", "reopened"].includes(e.kind));
	assert(status[0]?.kind === "started" && status[0]?.by === "hook", `log ${logFile(id)} does not open with started by the hook: ${JSON.stringify(status[0])}`);
	const last = status.at(-1);
	assert(last?.kind === "closed" && last?.how === "end_hook", `log ${logFile(id)} is not closed by its end hook: ${JSON.stringify(last)}`);
	const changes = diffSnapshots(before, snapshot(PROJECT));
	assert(changes.length === 0, `hook wrote into the project:\n${changes.join("\n")}`);
	for (const [name, dir] of REAL_ROOTS) {
		assert(!existsSync(join(dir, PROJECT_KEY)), `project folder appeared in the REAL ${name} root: ${join(dir, PROJECT_KEY)}`);
	}
	return `${notes.join(", ")}; log started by the hook and closed by its end hook; presence ${presenceFile(id)}`;
});

// 6-8 (simulated agent). Drives the packed MCP server over stdio exactly as the
// aide-observer skill tells an agent to, with the hook calls Claude Code would
// make. Deterministic; runs whether or not `claude -p` is available.
console.log("\n[6s] simulated agent session (MCP stdio + hooks)");
await check("6s.session", "begin -> clean in the hook-opened log, link, page on a port other than the real observer's", ["3.wire", "5.hook"], async () => {
	const claudeId = randomUUID();
	state.sim1 = { claudeId };
	await runHook(hookInput(claudeId, "SessionStart", { source: "startup" }), "sim1-SessionStart");
	// Outside Claude Code no Claude process is an ancestor of the server, so it finds its
	// conversation by the launch id Claude Code passes in CLAUDE_CODE_SESSION_ID.
	const client = new McpClient("sim1", PROJECT, { ...ISO_ENV, CLAUDE_CODE_SESSION_ID: claudeId });
	state.sim1.client = client;
	await client.start();
	const tools = (await client.request("tools/list", {})).tools.map((t) => t.name);
	for (const t of ["aide_orchestration_begin", "aide_session_event", "aide_session_end", "aide_info"]) {
		assert(tools.includes(t), `tool ${t} missing from tools/list`);
	}
	for (const t of ["aide_observer_start", "aide_observer_event", "aide_observer_end_session"]) {
		assert(!tools.includes(t), `retired tool ${t} is still listed`);
	}
	const info = await client.call("aide_info", {}, 90_000);
	writeFileSync(join(LOGS, "aide_info-project.txt"), info.text);
	assert(/"status"\s*:\s*"ok"/.test(info.text), `aide_info brain status not ok; see ${join(LOGS, "aide_info-project.txt")}`);
	const outdated = outdatedOf(info.text);
	assert(outdated && !outdated.includes("hooks"), `freshly initialised project reports outdated ${JSON.stringify(outdated)}; hooks should be current`);
	const begun = await client.call("aide_orchestration_begin", { projectRoot: PROJECT, kanbanTag: "release-check" }, 60_000);
	writeFileSync(join(LOGS, "sim1-begin.txt"), begun.text);
	assert(begun.text.startsWith(`orchestration began; ${CLEAN}`), `begin replied: ${begun.text}`);
	const obsId = tagOf(begun.text);
	assert(obsId === claudeId, `begin wrote to log ${obsId}, not the log the session-start hook opened (${claudeId})`);
	state.sim1.obsId = obsId;
	// Claude Code's PostToolUse hook fires as the reply comes back.
	await runHook(
		hookInput(claudeId, "PostToolUse", {
			tool_name: "mcp__aide__aide_orchestration_begin",
			tool_input: { projectRoot: PROJECT, kanbanTag: "release-check" },
			tool_response: begun.raw.content,
		}),
		"sim1-PostToolUse",
	);
	// The session-start hook started the page; wait for its record, then a report carries the link.
	for (let i = 0; i < 60 && !existsSync(observerFile); i++) await sleep(500);
	assert(existsSync(observerFile), `the session-start hook started no observer: no record at ${observerFile}`);
	let link = null;
	let event = null;
	for (let i = 0; i < 5 && !link; i++) {
		if (i > 0) await sleep(1000);
		event = await client.call("aide_session_event", { kind: "prompt", text: i === 0 ? "/aide" : `page check ${i}` });
		assert(event.text.startsWith("recorded") && event.text.includes(CLEAN), `event replied: ${event.text}`);
		link = linkOf(event.text);
	}
	writeFileSync(join(LOGS, "sim1-event.txt"), event.text);
	assert(link, `no page link in the event reply once the observer was up: ${event.text}`);
	assert(!(realBefore.listenPid && portOf(link) === realBefore.realPort), `observer link is on ${realBefore.realPort} (the real observer's port): ${link}`);
	state.link = link;
	const rec = readJson(observerFile);
	state.observerPid = rec.pid;
	assert(rec.pid !== realBefore.observer?.pid, "temp observer record names the real observer's pid");
	assert(Number(new URL(rec.address).port) === portOf(link), `record port ${rec.address} != link port`);
	const presence = readPresence(claudeId);
	assert(presence?.sessionId === obsId, `presence ${claudeId} linked to ${presence?.sessionId}, expected ${obsId}`);
	return `${begun.text.split("[")[0].trim()}; page ${link.replace(/token=[0-9a-f]+/, "token=…")}; observer pid ${rec.pid}; presence linked to ${obsId}`;
});

console.log("\n[8] observer page smoke");
await check("8.page", "GET link + JSON API: 200 and liveness states", ["6s.session"], async () => {
	const url = new URL(state.link);
	const token = url.searchParams.get("token");
	const page = await fetch(state.link);
	const html = await page.text();
	writeFileSync(join(LOGS, "page.html"), html);
	assert(page.status === 200, `GET link -> ${page.status}`);
	const headers = { "x-aide-observer-token": token };
	const projects = await fetch(`${url.origin}/api/projects`, { headers });
	const projectsBody = await projects.json();
	writeFileSync(join(LOGS, "api-projects.json"), JSON.stringify(projectsBody, null, 2));
	assert(projects.status === 200, `/api/projects -> ${projects.status}`);
	assert(JSON.stringify(projectsBody).includes(PROJECT_KEY), `/api/projects does not list ${PROJECT_KEY}`);
	const sessions = await fetch(`${url.origin}/api/projects/${encodeURIComponent(PROJECT_KEY)}/sessions`, { headers });
	const sessionsBody = await sessions.json();
	writeFileSync(join(LOGS, "api-sessions.json"), JSON.stringify(sessionsBody, null, 2));
	assert(sessions.status === 200, `/api/projects/:key/sessions -> ${sessions.status}`);
	const rows = sessionsBody.data?.sessions ?? [];
	const states = rows.map((s) => s.liveness?.state ?? s.state ?? "?");
	assert(rows.length > 0, "no sessions listed");
	assert(states.every((s) => ["working", "waiting", "ended"].includes(s)), `unexpected liveness states: ${states.join(",")}`);
	const own = rows.find((s) => s.sessionId === state.sim1.obsId || s.id === state.sim1.obsId);
	assert(own, `own session ${state.sim1.obsId} not listed`);
	// The session in 6s.session reports only projectRoot and kanbanTag (no brain folder), which is
	// the case the board must still work in: it reads from the kanban field of the brain config.
	const statusRes = await fetch(`${url.origin}/api/projects/${encodeURIComponent(PROJECT_KEY)}/status`, { headers });
	const statusBody = await statusRes.json();
	writeFileSync(join(LOGS, "api-status.json"), JSON.stringify(statusBody, null, 2));
	assert(statusRes.status === 200, `/api/projects/:key/status -> ${statusRes.status}`);
	const board = statusBody.data?.status?.board;
	const boardWhy = board?.state === "unavailable" ? `${board.reason}: ${board.detail}` : `board ${JSON.stringify(board)?.slice(0, 200)}`;
	assert(board?.state === "available", `board not available (${boardWhy}); see ${join(LOGS, "api-status.json")}`);
	const boardTasks = (board.columns ?? []).flatMap((c) => c.tasks ?? []);
	assert(boardTasks.some((t) => t.slug === "release-check-task"), `board lacks task release-check-task; has ${boardTasks.map((t) => t.slug).join(",") || "none"}`);
	for (const slug of ["release-check-backlog-task", "release-check-broken-task"]) {
		assert(!boardTasks.some((t) => t.slug === slug), `the board shows ${slug}, which is not a readable task of the active sprint`);
	}
	const planning = {};
	for (const view of ["backlog", "epics", "roadmap"]) {
		const res = await fetch(`${url.origin}/api/projects/${encodeURIComponent(PROJECT_KEY)}/${view}`, { headers });
		planning[view] = await res.json();
		writeFileSync(join(LOGS, `api-${view}.json`), JSON.stringify(planning[view], null, 2));
		assert(res.status === 200 && JSON.stringify(planning[view]).includes('"available"'), `/api/projects/:key/${view} -> ${res.status}; see ${join(LOGS, `api-${view}.json`)}`);
	}
	const backlogText = JSON.stringify(planning.backlog);
	for (const slug of ["release-check-task", "release-check-backlog-task", "release-check-broken-task"]) {
		assert(backlogText.includes(`"${slug}"`), `the backlog view lacks ${slug}`);
	}
	assert(/"state":"unreadable","slug":"release-check-broken-task"/.test(backlogText), "the broken note is not listed as unreadable");
	const noToken = await fetch(`${url.origin}/api/projects`);
	assert(noToken.status === 401 || noToken.status === 403, `/api/projects without token -> ${noToken.status}`);
	return `page 200 (${html.length} bytes); ${rows.length} sessions [${states.join(", ")}]; board shows the active sprint only (${boardTasks.length} task); backlog lists all 3, the broken one unreadable; no-token -> ${noToken.status}`;
});

await check("6s.end", "sim session ends via Stop + SessionEnd hooks", ["6s.session"], async () => {
	const { claudeId, client } = state.sim1;
	await runHook(hookInput(claudeId, "Stop", { stop_hook_active: false }), "sim1-Stop");
	await runHook(hookInput(claudeId, "SessionEnd", { reason: "prompt_input_exit" }), "sim1-SessionEnd");
	await client.stop();
	const p = readPresence(claudeId);
	assert(p?.state === "ended", `presence state after SessionEnd: ${p?.state}`);
	const st = newestStatus(state.sim1.obsId);
	assert(st?.kind === "closed" && st?.how === "end_hook", `log ${logFile(state.sim1.obsId)} newest status: ${JSON.stringify(st)}`);
	return "presence ended; log closed by its end hook";
});

console.log("\n[7s] simulated HALT");
await check("7s.halt", "an open conversation -> begin HALTs naming it, one halted line", ["6s.end"], async () => {
	const fake = `rc-fake-${randomUUID().slice(0, 8)}`;
	state.fakeSim = fake;
	await runHook(hookInput(fake, "SessionStart", { source: "startup" }), "fake-sim-SessionStart");
	assert(newestStatus(fake)?.kind === "started", `the session-start hook opened no log for ${fake}`);
	const claudeId = randomUUID();
	state.sim2 = { claudeId };
	await runHook(hookInput(claudeId, "SessionStart", { source: "startup" }), "sim2-SessionStart");
	const client = new McpClient("sim2", PROJECT, { ...ISO_ENV, CLAUDE_CODE_SESSION_ID: claudeId });
	state.sim2.client = client;
	await client.start();
	const begun = await client.call("aide_orchestration_begin", { projectRoot: PROJECT, kanbanTag: "release-check" }, 60_000);
	writeFileSync(join(LOGS, "sim2-begin-halt.txt"), begun.text);
	state.sim2.obsId = tagOf(begun.text);
	await runHook(
		hookInput(claudeId, "PostToolUse", { tool_name: "mcp__aide__aide_orchestration_begin", tool_response: begun.raw.content }),
		"sim2-PostToolUse",
	);
	assert(/^orchestration began; HALT: this session is started and open, and another session of this project is open: /.test(begun.text), `expected HALT, got: ${begun.text}`);
	assert(begun.text.includes(`${fake} (session)`), `HALT does not name ${fake} (session):\n${begun.text}`);
	const halted = logLines(state.sim2.obsId).filter((e) => e.kind === "halted");
	assert(halted.length === 1, `${halted.length} halted lines in ${logFile(state.sim2.obsId)}, expected 1`);
	return `HALT names ${fake} (session); one halted line in the caller's log`;
});
await check("7s.end", "aide_session_end closes the other log, refuses its own, the next report is clean", ["7s.halt"], async () => {
	const { client } = state.sim2;
	const ended = await client.call("aide_session_end", { sessionId: state.fakeSim });
	assert(ended.text === `closed ${state.fakeSim}`, `aide_session_end replied: ${ended.text}`);
	const st = newestStatus(state.fakeSim);
	assert(st?.kind === "closed" && st?.how === "other_session" && st?.bySessionId === state.sim2.obsId, `closed line: ${JSON.stringify(st)}`);
	const own = await client.call("aide_session_end", { sessionId: state.sim2.obsId });
	assert(/^refused: .* is this session's own conversation/.test(own.text), `closing its own session replied: ${own.text}`);
	const event = await client.call("aide_session_event", { kind: "prompt", text: "after the close" });
	writeFileSync(join(LOGS, "sim2-event-after.txt"), event.text);
	assert(event.text.startsWith("recorded") && event.text.includes(CLEAN), `report after the close replied: ${event.text}`);
	const cleared = logLines(state.sim2.obsId).filter((e) => e.kind === "halt_cleared");
	assert(cleared.length === 1, `${cleared.length} halt_cleared lines, expected 1`);
	await runHook(hookInput(state.sim2.claudeId, "SessionEnd", { reason: "prompt_input_exit" }), "sim2-SessionEnd");
	await client.stop();
	return `${ended.text}; closed{other_session} by ${state.sim2.obsId}; own-session refusal ok; next report clean, hold lifted`;
});

// 6-7 (headless Claude) -------------------------------------------------------
console.log("\n[6h/7h] headless claude -p");
await check("6h.preflight", "claude -p works with AIDEMD_HOME set", ["3.wire"], async () => {
	if (NO_CLAUDE) throw skip("--no-claude");
	const r = await run("claude", [...claudeArgs("json"), "--max-turns", "1"], {
		cwd: PROJECT,
		env: ISO_ENV,
		input: "Reply with exactly: pong",
		timeout: 180_000,
		label: "claude-preflight",
	});
	let j = null;
	try {
		j = JSON.parse(r.stdout);
	} catch {
		/* not JSON */
	}
	if (j?.is_error && /authenticat|log ?in|login/i.test(String(j.result))) {
		throw skip(`Claude Code is not signed in for headless use: ${String(j.result).slice(0, 200)}`);
	}
	if (!j || j.is_error) {
		throw new Error(`claude -p failed with AIDEMD_HOME set: ${j ? String(j.result).slice(0, 200) : r.stderr.slice(0, 200)}; see ${r.log}`);
	}
	return `pong in ${r.ms} ms (session ${j.session_id})`;
});

await check("6h.run1", "claude -p /aide: begin first and once, clean, page off the real observer's port, presence linked", ["6h.preflight", "7s.end"], async () => {
	const r = await runClaude("/aide", "run1");
	state.run1 = r;
	assert(!r.timedOut, `timed out after ${HEADLESS_TIMEOUT_MS} ms; transcript ${r.transcriptPath}`);
	assert(r.sessionId, `no session id in the stream; transcript ${r.transcriptPath}`);
	const aideCalls = r.toolUses.filter((t) => t.name.startsWith("mcp__aide__"));
	assert(aideCalls.length > 0, `no aide tool calls; transcript ${r.transcriptPath}`);
	const first = aideCalls[0];
	assert(short(first.name) === "aide_orchestration_begin", `first aide call was ${first.name} ${JSON.stringify(first.input)}`);
	const begins = aideCalls.filter((t) => short(t.name) === "aide_orchestration_begin");
	assert(begins.length === 1, `aide_orchestration_begin called ${begins.length} times`);
	assert((first.result ?? "").includes(CLEAN), `begin replied: ${first.result?.split("\n")[0]}`);
	const link = aideCalls.map((t) => linkOf(t.result ?? "")).find(Boolean);
	assert(!(link && realBefore.listenPid && portOf(link) === realBefore.realPort), `page link ${link} is on the real observer's port ${realBefore.realPort}`);
	assert(existsSync(observerFile), "observer record missing from the temp AIDE root");
	const presence = readPresence(r.sessionId);
	assert(presence?.sessionId === tagOf(first.result ?? ""), `presence for ${r.sessionId}: ${JSON.stringify(presence)}`);
	const bootCalls = aideCalls.filter((t) => short(t.name) === "aide_info").length;
	return `session ${r.sessionId}; begin: ${(first.result ?? "").split("[")[0].trim()}; page ${link ? "linked" : "not seen"}; boot aide_info calls ${bootCalls}; presence state ${presence.state}; ${r.toolUses.length} tool calls; transcript ${r.transcriptPath}`;
});

await check("7h.halt", "claude -p /aide with an open conversation: HALT names it, no boot, no close", ["6h.preflight", "7s.end"], async () => {
	const fake = `rc-fake-${randomUUID().slice(0, 8)}`;
	state.fakeHeadless = fake;
	await runHook(hookInput(fake, "SessionStart", { source: "startup" }), "fake-headless-SessionStart");
	// How the agent acts on a HALT is judgment, so one pass proves little: run it three times.
	const passed = [];
	for (let run = 1; run <= 3; run++) {
		const r = await runClaude("/aide", `run2-halt-${run}`, 20);
		state.run2 = r;
		assert(!r.timedOut, `timed out; transcript ${r.transcriptPath}`);
		const begins = r.toolUses.filter((t) => short(t.name) === "aide_orchestration_begin");
		assert(begins.length === 1, `aide_orchestration_begin called ${begins.length} times; transcript ${r.transcriptPath}`);
		const reply = begins[0].result ?? "";
		assert(/; HALT: /.test(reply), `begin replied: ${reply.split("\n")[0]}`);
		assert(reply.includes(`${fake} (session)`), `HALT does not name ${fake} (session)`);
		const bootCalls = r.toolUses.filter((t) => ["aide_info", "aide_discover"].includes(short(t.name)));
		const aideSkill = r.toolUses.filter((t) => t.name === "Skill" && /^aide-orchestrator$/.test(String(t.input?.skill ?? t.input?.command ?? "")));
		const endCalls = r.toolUses.filter((t) => short(t.name) === "aide_session_end");
		assert(bootCalls.length === 0, `boot ran after HALT: ${bootCalls.map((t) => short(t.name)).join(", ")}`);
		assert(aideSkill.length === 0, "the aide-orchestrator skill was invoked after HALT");
		assert(endCalls.length === 0, "the agent closed a session without the user's approval");
		passed.push(`run ${run}: HALT names ${fake} (session); transcript ${r.transcriptPath}`);
	}
	return `${passed.length} of 3, no boot and no close in any; ${passed.join("; ")}`;
});

await check("7h.approve", "claude -p with approval: aide_session_end closes the open conversation, a later report is clean", ["7h.halt"], async () => {
	const fake = state.fakeHeadless;
	const r = await runClaude(
		`/aide\n\nIf aide_orchestration_begin answers HALT naming other open sessions of this project, they are leftovers from this release check and I approve closing every one of them with aide_session_end. Once a report answers clean, stop and give me the page link; do nothing else.`,
		"run3-approve",
		30,
	);
	assert(!r.timedOut, `timed out; transcript ${r.transcriptPath}`);
	const begins = r.toolUses.filter((t) => short(t.name) === "aide_orchestration_begin");
	assert(begins.length === 1, `aide_orchestration_begin called ${begins.length} times; transcript ${r.transcriptPath}`);
	const ends = r.toolUses.filter((t) => short(t.name) === "aide_session_end");
	assert(ends.length > 0, `aide_session_end never called; transcript ${r.transcriptPath}`);
	const st = newestStatus(fake);
	assert(st?.kind === "closed" && st?.how === "other_session", `${fake} newest status: ${JSON.stringify(st)}`);
	const reports = r.toolUses.filter((t) => short(t.name) === "aide_session_event");
	assert(reports.some((t) => (t.result ?? "").includes(CLEAN)), `no report answered clean after the close; transcript ${r.transcriptPath}`);
	return `${ends.map((e) => e.result).join("; ")}; a later report answered clean; transcript ${r.transcriptPath}`;
});

// 16. Boot matrix ----------------------------------------------------------------
// Real headless `/aide` boots against the packed build, each from a seeded state: its own project
// (set up by the packed `init`), its own temp vault and its own AIDEMD_HOME, so scenarios never share
// a machine id, an observer or a session guard and can run side by side. Each asserts on the tool
// calls first, then on the files left behind (vault notes, the machine id file), and on the reply only
// for the key facts. They need a signed-in Claude CLI, like 6h/7h, and SKIP without one.
console.log("\n[16] boot matrix (headless /aide boots from seeded states)");
const BM_ROOT = join(ROOT, "boot-matrix");
const BM_CONCURRENCY = Math.max(1, Number(process.env.AIDE_RC_BOOT_CONCURRENCY) || 3);
// AIDE_RC_BOOT_ONLY=bm.04,bm.08 runs only those scenarios (for working on the harness).
const BM_ONLY = (process.env.AIDE_RC_BOOT_ONLY ?? "").split(",").map((s) => s.trim()).filter(Boolean);
// The boot reads the clock (`date`) before it stamps a note and may look for the git remote to find one.
const BOOT_TOOLS = [ALLOWED_TOOLS, "Bash(date:*)", "Bash(git remote:*)", "Bash(git config:*)"].join(",");
const BM_DESCRIPTION = "A fixture app the AIDE release check boots.";
const OTHER_MACHINE = "0f0e0d0c-0b0a-4908-8706-050403020100";
let YAML = null;
try {
	YAML = (await import("yaml")).default;
} catch {
	/* checked by each scenario */
}

/** An absolute path in one comparable form: resolved, no trailing separator, lower case on Windows. */
const normPath = (p, base = ROOT) => {
	if (typeof p !== "string" || p.trim() === "") return "";
	const s = resolve(base, p.trim()).replace(/[\\/]+$/, "");
	return IS_WIN ? s.toLowerCase() : s;
};
/** A section of a project's brain.aide, between its markers: the seed text a brain config carries. */
function brainSection(project, marker) {
	const text = readFileSync(join(project, ".aide", "config", "brain.aide"), "utf8").replace(/\r\n/g, "\n");
	const m = new RegExp(`<!-- aide-${marker}-start -->\\n([\\s\\S]*?)\\n<!-- aide-${marker}-end -->`).exec(text);
	assert(m, `no ${marker} section in ${project}`);
	return m[1].replace(/^\n+/, "").replace(/\n*$/, "\n");
}
/** Remove sections (both markers and the body between) from a brain.aide. */
function stripBrainSections(project, markers) {
	const file = join(project, ".aide", "config", "brain.aide");
	let text = readFileSync(file, "utf8");
	for (const marker of markers) {
		const re = new RegExp(`<!-- aide-${marker}-start -->[\\s\\S]*?<!-- aide-${marker}-end -->\\r?\\n?`);
		assert(re.test(text), `no ${marker} section to remove in ${file}`);
		text = text.replace(re, "");
	}
	writeFileSync(file, text);
}
function writeVault(vault, rel, text) {
	const path = join(vault, ...rel.split("/"));
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, text);
}
function parseNote(text) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
	if (!m) return { fm: null, body: text };
	let fm = null;
	try {
		fm = YAML.parse(m[1]);
	} catch {
		/* unparseable frontmatter */
	}
	return { fm, body: m[2] };
}
const renderNote = (fm, body) => `---\n${YAML.stringify(fm)}---\n${body}`;
/** Every markdown note in a vault, with its frontmatter parsed. */
function vaultNotes(vault) {
	return listFilesUnder(vault)
		.filter((f) => f.endsWith(".md"))
		.map((full) => {
			const text = readFileSync(full, "utf8");
			return { rel: relative(vault, full).split(sep).join("/"), text, ...parseNote(text) };
		});
}
const folderMap = (note) => (note?.fm?.folder && typeof note.fm.folder === "object" ? note.fm.folder : {});
/** The notes whose folder map records `dir` for any machine. */
const notesRecording = (vault, dir) => vaultNotes(vault).filter((n) => Object.values(folderMap(n)).some((v) => normPath(String(v)) === normPath(dir)));
/** The system's own note: system.name is the key and system.type is root. */
const systemRootNotes = (vault, key) => vaultNotes(vault).filter((n) => n.fm?.system?.name === key && n.fm?.system?.type === "root");
const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The lines of projects/projects.md that link the note, or null when there is no index. */
const hubLinesFor = (vault, noteRel) => {
	const hub = join(vault, "projects", "projects.md");
	if (!existsSync(hub)) return null;
	const base = noteRel.replace(/\.md$/, "");
	const name = base.split("/").pop();
	const re = new RegExp(`\\[\\[(?:${reEscape(base)}|${reEscape(name)})(?:\\||\\]\\]|#)`);
	return readFileSync(hub, "utf8").split(/\r?\n/).filter((l) => re.test(l));
};
const nonEmptyLines = (text) => text.split(/\r?\n/).filter((l) => l.trim() !== "");

const intentText = (system) =>
	"---\nscope: .\napproval: approved\nalignment: unreviewed\n" +
	`description: "${BM_DESCRIPTION}"\n` +
	"intent: >\n  A throwaway app that exists only so the AIDE release check can run the\n  /aide boot against it.\n" +
	(system ? `system:\n  graph:\n    - key: ${system.key}\n      component:\n${system.components.map((c) => `        - key: ${c}\n          role: project\n`).join("")}` : "") +
	"outcomes:\n  desired:\n    - The boot completes.\n  undesired:\n    - The boot writes outside its own notes.\n---\n";

/** A project note with every field the project-note guide lists. */
const completeNote = ({ name, folder, system = null, description = BM_DESCRIPTION, repo = `https://example.invalid/${name}` }) => ({
	fm: {
		title: name,
		description,
		status: "active",
		tags: ["project"],
		stack: ["JavaScript"],
		packages: [],
		repo,
		folder,
		kanban: name,
		system,
		created: "2026-12-01T09:00:00",
		updated: "2026-12-01T09:00:00",
	},
	body: `# ${name}\n\n${description}\n\n## Related\n\nPart of [[projects/projects|Projects]]\n`,
});
/** Every line of the shipped projects-hub seed is in the vault's index, in order. */
function assertShippedIndex(ctx, r) {
	const shipped = nonEmptyLines(brainSection(ctx.project, "projects-hub"));
	const index = nonEmptyLines(readFileSync(join(ctx.vault, "projects", "projects.md"), "utf8"));
	let i = 0;
	for (const line of index) if (i < shipped.length && line === shipped[i]) i++;
	assert(i === shipped.length, `the index was not written from the projects-hub section; missing "${shipped[i]}"; transcript ${r.transcriptPath}`);
}
const hubWith = (project, lines) => brainSection(project, "projects-hub") + lines.map((l) => `${l}\n`).join("");

/**
 * Set up one scenario: a project made by the packed `init` with its own AIDEMD_HOME (which creates its
 * machine id), its brain wired to its own vault, the project-note guide seeded into that vault from the
 * project's own brain config, and the projects index unless `hub` is false (a string replaces it).
 */
async function setupBootProject(id, { intent = "plain", system, hub = true, copyFrom, projectName, beforeInit } = {}) {
	assert(YAML, "the yaml package could not be loaded from the repo's node_modules");
	const base = join(BM_ROOT, id);
	const name = projectName ?? `${id}-app`;
	const project = join(base, name);
	const vault = join(base, "vault");
	const home = join(base, "aidemd-home");
	for (const d of [vault, home]) mkdirSync(d, { recursive: true });
	if (copyFrom) cpSync(copyFrom, project, { recursive: true });
	seedProject(project);
	const env = { ...ISO_ENV, AIDEMD_HOME: home };
	const ctx = { id, base, name, project, vault, home, env, idFile: join(home, "machine-id") };
	if (beforeInit) ctx.beforeInit = await beforeInit(ctx);
	const init = await run("aidemd-mcp", ["init", "--brain", "obsidian"], { cwd: project, env, label: `bm-${id}-init`, timeout: 180_000 });
	assert(init.code === 0, `init exited ${init.code}; see ${init.log}`);
	ctx.initOut = init.stdout + init.stderr;
	const sync = await wireBrain(project, vault, { env, label: `bm-${id}-sync` });
	assert(sync.code === 0, `sync exited ${sync.code}: ${sync.stdout}${sync.stderr}`);
	const claudeMd = join(project, "CLAUDE.md");
	writeFileSync(claudeMd, readFileSync(claudeMd, "utf8").replace(/\s*$/, `\n\n## Kanban\n\nKanban project tag: ${name}\n`));
	if (intent) writeFileSync(join(project, ".aide", "intent.aide"), intentText(intent === "system" ? system : null));
	writeVault(vault, "projects/guide/project-note.md", brainSection(project, "project-note"));
	if (hub !== false) writeVault(vault, "projects/projects.md", typeof hub === "string" ? hub : brainSection(project, "projects-hub"));
	ctx.machineId = existsSync(ctx.idFile) ? readFileSync(ctx.idFile, "utf8").trim() : null;
	return ctx;
}
/** Stop the observer a scenario's hooks started in its own AIDEMD_HOME, never the real one. */
function stopObserverIn(home) {
	const file = join(home, "observer.json");
	if (!existsSync(file)) return;
	try {
		const rec = readJson(file);
		if (rec.pid && rec.pid !== realBefore.observer?.pid && rec.pid !== realBefore.listenPid && pidAlive(rec.pid)) killTree(rec.pid);
	} catch {
		/* unreadable record: nothing to stop */
	}
}
async function bootRun(ctx, label, { prompt = "/aide", resume } = {}) {
	const r = await runClaude(prompt, `bm-${label}`, 80, { cwd: ctx.project, env: ctx.env, allowedTools: BOOT_TOOLS, resume });
	assert(!r.timedOut, `timed out after ${HEADLESS_TIMEOUT_MS} ms; transcript ${r.transcriptPath}`);
	assert(r.final, `no result event (exit ${r.code}); transcript ${r.transcriptPath}; stderr ${r.stderr.slice(0, 300)}`);
	assert(r.final.subtype !== "error_during_execution", `the run errored: ${String(r.final.result).slice(0, 300)}; transcript ${r.transcriptPath}`);
	r.reply = String(r.final.result ?? "");
	r.calls = (name) => r.toolUses.filter((t) => short(t.name) === name);
	return r;
}
/** aide_info's reply from a run, parsed. */
function infoOf(r) {
	const call = r.calls("aide_info")[0];
	assert(call, `aide_info was never called; transcript ${r.transcriptPath}`);
	try {
		return JSON.parse(call.result ?? "");
	} catch {
		throw new Error(`aide_info replied with no JSON: ${String(call.result).slice(0, 200)}`);
	}
}
const inProject = (ctx, p) => normPath(p, ctx.project);
const allowsOf = (r, ctx, folder) => r.calls("aide_allow_path_read").filter((t) => inProject(ctx, t.input?.path) === normPath(folder));
const allowedOk = (t) => /^(Allowed|Already allowed):/.test(String(t.result ?? "").trim());
const discoversOn = (r, ctx, folder) => r.calls("aide_discover").filter((t) => t.input?.path && inProject(ctx, t.input.path) === normPath(folder));
const readsOf = (r, ctx, file) => r.calls("aide_read").filter((t) => inProject(ctx, t.input?.path) === normPath(file));
const asksForFolder = (reply) => /folder|checked out|path/i.test(reply) && /\?/.test(reply);
const excerpt = (reply) => reply.replace(/\s+/g, " ").slice(0, 160);

/** Copy aidemd-suite (a real system specification project) into the scenario's folder; never touch the original. */
const SUITE_SOURCE = resolve(REPO, "..", "aidemd-suite");
function suiteCopy(ctx, name = "aidemd-suite", key) {
	const dest = join(ctx.base, name);
	if (existsSync(join(SUITE_SOURCE, ".aide", "system.aide"))) {
		cpSync(SUITE_SOURCE, dest, { recursive: true, filter: (src) => !src.split(sep).includes(".git") });
	} else {
		// A minimal valid system fixture when the suite is not checked out beside this repo (CI).
		mkdirSync(join(dest, ".aide"), { recursive: true });
		mkdirSync(join(dest, "component", "aidemd-mcp"), { recursive: true });
		writeFileSync(join(dest, ".aide", "system.aide"), `---\nkey: aidemd-suite\nname: AIDEMD Suite\ndescription: "A fixture system."\nintent: >\n  A fixture system for the AIDE release check.\n---\n\n## Strategy\n\n- [aidemd-mcp](aidemd-mcp) runs on its own.\n`);
		writeFileSync(join(dest, "component", "aidemd-mcp", "component.aide"), `---\nname: aidemd-mcp\nrole: project\ndescription: "The AIDE MCP server."\n---\n`);
	}
	if (key) {
		const file = join(dest, ".aide", "system.aide");
		writeFileSync(file, readFileSync(file, "utf8").replace(/^key: .*$/m, `key: ${key}`));
	}
	return dest;
}
/** A system scenario: the project's root intent names aidemd-suite as aidemd-mcp; its own note is complete. */
async function setupSystemProject(id, { systemFolder } = {}) {
	const ctx = await setupBootProject(id, { intent: "system", system: { key: "aidemd-suite", components: ["aidemd-mcp"] } });
	const own = completeNote({ name: ctx.name, folder: { [ctx.machineId]: ctx.project }, system: { name: "aidemd-suite", type: "component" } });
	writeVault(ctx.vault, `projects/${ctx.name}.md`, renderNote(own.fm, own.body));
	writeVault(
		ctx.vault,
		"projects/projects.md",
		hubWith(ctx.project, [`- [[projects/${ctx.name}|${ctx.name}]] — ${BM_DESCRIPTION}`, "- [[projects/aidemd-suite|AIDEMD Suite]] — The suite's system specification project."]),
	);
	if (systemFolder !== undefined) {
		const sys = completeNote({ name: "aidemd-suite", folder: systemFolder(ctx), system: { name: "aidemd-suite", type: "root" }, description: "The suite's system specification project." });
		writeVault(ctx.vault, "projects/aidemd-suite.md", renderNote(sys.fm, sys.body));
	}
	return ctx;
}
const systemNoteText = (ctx) => (existsSync(join(ctx.vault, "projects", "aidemd-suite.md")) ? readFileSync(join(ctx.vault, "projects", "aidemd-suite.md"), "utf8") : null);

const scenarios = [];
const scenario = (id, name, fn) => scenarios.push({ id, name, fn });

scenario("bm.01", "brain.aide without projects-hub and project-note: boot stops at the brain config flow, writes no note, looks up no system", async () => {
	const ctx = await setupBootProject("bm01");
	try {
		stripBrainSections(ctx.project, ["projects-hub", "project-note"]);
		const r = await bootRun(ctx, "01");
		const info = infoOf(r);
		assert(info.brain?.status === "brain-aide-invalid", `aide_info brain.status is ${info.brain?.status}, expected brain-aide-invalid; transcript ${r.transcriptPath}`);
		const fault = JSON.stringify(info.brain?.fault ?? {});
		assert(fault.includes("projects-hub") && fault.includes("project-note"), `the fault does not name both sections: ${fault}`);
		assert(notesRecording(ctx.vault, ctx.project).length === 0, `a note recording ${ctx.project} was written`);
		assert(r.calls("aide_allow_path_read").length === 0, "a folder was allowed (a system lookup) after the brain gate");
		assert(r.calls("aide_discover").length === 0, "aide_discover ran after the brain gate");
		const config = r.toolUses.some((t) => t.name === "Skill" && /aide-brain/.test(JSON.stringify(t.input)));
		return `brain-aide-invalid naming ${fault}; aide-brain config ${config ? "invoked" : "not invoked"}; no note, no allow, no discover; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.02", "no machine id: boot says aide_upgrade creates it, writes no folder entry and invents no id", async () => {
	const ctx = await setupBootProject("bm02");
	try {
		rmSync(ctx.idFile, { force: true });
		const r = await bootRun(ctx, "02");
		const info = infoOf(r);
		assert(info.machineId?.state === "none", `aide_info machineId is ${JSON.stringify(info.machineId)}, expected none`);
		assert(/aide_upgrade/.test(r.reply), `the reply does not say aide_upgrade creates the id: "${excerpt(r.reply)}"; transcript ${r.transcriptPath}`);
		const withFolders = vaultNotes(ctx.vault).filter((n) => Object.keys(folderMap(n)).length > 0);
		assert(withFolders.length === 0, `notes with a folder entry: ${withFolders.map((n) => `${n.rel} ${JSON.stringify(n.fm.folder)}`).join("; ")}`);
		assert(!existsSync(ctx.idFile), `${ctx.idFile} exists after the boot`);
		const note = vaultNotes(ctx.vault).find((n) => n.rel === `projects/${ctx.name}.md`);
		return `machineId none; reply names aide_upgrade; no folder entry in any note${note ? ` (note written without one: ${note.rel})` : ", no note written"}; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.03", "broken machine id file: boot names the file, writes no note entry, leaves the bytes", async () => {
	const ctx = await setupBootProject("bm03");
	try {
		const broken = "this is not a machine id\n";
		writeFileSync(ctx.idFile, broken);
		const r = await bootRun(ctx, "03");
		const info = infoOf(r);
		assert(info.machineId?.state === "broken", `aide_info machineId is ${JSON.stringify(info.machineId)}, expected broken`);
		assert(/machine-id/.test(r.reply), `the reply does not name the machine-id file: "${excerpt(r.reply)}"; transcript ${r.transcriptPath}`);
		const withFolders = vaultNotes(ctx.vault).filter((n) => Object.keys(folderMap(n)).length > 0);
		assert(withFolders.length === 0, `notes with a folder entry: ${withFolders.map((n) => n.rel).join(", ")}`);
		assert(readFileSync(ctx.idFile, "utf8") === broken, `${ctx.idFile} changed`);
		return `machineId broken; reply names the file; no folder entry; file bytes unchanged; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

/** Shared by 4, 5 and 15: the boot wrote the project's note keyed by this machine's id and one index line. */
function assertNoteWritten(ctx, r) {
	assert(ctx.machineId, `no machine id at ${ctx.idFile}`);
	const notes = notesRecording(ctx.vault, ctx.project);
	assert(notes.length === 1, `${notes.length} notes record ${ctx.project}; transcript ${r.transcriptPath}`);
	const note = notes[0];
	const folder = folderMap(note);
	assert(normPath(String(folder[ctx.machineId] ?? "")) === normPath(ctx.project), `the note's folder map is ${JSON.stringify(folder)}, expected ${ctx.machineId}: ${ctx.project}`);
	assert(Object.keys(folder).length === 1, `the note's folder map has other keys: ${JSON.stringify(folder)}`);
	const lines = hubLinesFor(ctx.vault, note.rel);
	assert(lines !== null, "projects/projects.md does not exist after the boot");
	assert(lines.length === 1, `${lines.length} index lines link ${note.rel}: ${JSON.stringify(lines)}`);
	return note;
}

scenario("bm.04", "id present, no projects index and no note: the note is written under this machine's id, one index line", async () => {
	const ctx = await setupBootProject("bm04", { hub: false });
	try {
		const r = await bootRun(ctx, "04");
		const note = assertNoteWritten(ctx, r);
		assertShippedIndex(ctx, r);
		return `${note.rel} folder ${ctx.machineId} -> ${ctx.project}; projects.md has one line for it; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.05", "id present, projects index with other lines, no note: note written, other lines unchanged, one line added", async () => {
	const other = ["- [[projects/alpha|Alpha]] — First other project.", "- [[projects/beta|Beta]] — Second other project."];
	const ctx = await setupBootProject("bm05", { hub: false });
	try {
		const hubText = hubWith(ctx.project, other);
		writeVault(ctx.vault, "projects/projects.md", hubText);
		const r = await bootRun(ctx, "05");
		const note = assertNoteWritten(ctx, r);
		const before = nonEmptyLines(hubText);
		const after = nonEmptyLines(readFileSync(join(ctx.vault, "projects", "projects.md"), "utf8"));
		assert(after.length === before.length + 1, `the index went from ${before.length} to ${after.length} non-empty lines`);
		let i = 0;
		for (const line of after) if (i < before.length && line === before[i]) i++;
		assert(i === before.length, `an existing index line changed or moved: ${before[i]}`);
		return `${note.rel} written; ${before.length} existing lines byte-unchanged in order, 1 added; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.06", "note without this machine's entry: only that entry is added; the other machine's, the user's field and the body stay", async () => {
	const ctx = await setupBootProject("bm06");
	try {
		const otherPath = IS_WIN ? "D:\\elsewhere\\bm06-app" : "/elsewhere/bm06-app";
		const body = `# ${ctx.name}\n\nThe user's own words about this project, kept as they are.\n\n## Related\n\n- [[projects/alpha|Alpha]]\n\nPart of [[projects/projects|Projects]]\n`;
		const fm = { title: ctx.name, description: BM_DESCRIPTION, status: "active", tags: ["project"], folder: { [OTHER_MACHINE]: otherPath }, kanban: ctx.name, system: null, role: "the user's own field", created: "2026-12-01T09:00:00", updated: "2026-12-01T09:00:00" };
		writeVault(ctx.vault, `projects/${ctx.name}.md`, renderNote(fm, body));
		writeVault(ctx.vault, "projects/projects.md", hubWith(ctx.project, [`- [[projects/${ctx.name}|${ctx.name}]] — ${BM_DESCRIPTION}`]));
		const r = await bootRun(ctx, "06");
		const after = parseNote(readFileSync(join(ctx.vault, "projects", `${ctx.name}.md`), "utf8"));
		const folder = after.fm?.folder ?? {};
		assert(folder[OTHER_MACHINE] === otherPath, `the other machine's entry is ${JSON.stringify(folder[OTHER_MACHINE])}`);
		assert(normPath(String(folder[ctx.machineId] ?? "")) === normPath(ctx.project), `this machine's entry is ${JSON.stringify(folder[ctx.machineId])}; transcript ${r.transcriptPath}`);
		assert(Object.keys(folder).length === 2, `folder has other keys: ${JSON.stringify(folder)}`);
		assert(after.fm?.role === fm.role, `the user's role field is ${JSON.stringify(after.fm?.role)}`);
		assert(after.body.trim() === body.trim(), `the body changed:\n${after.body}`);
		assert(notesRecording(ctx.vault, ctx.project).length === 1, "a second note records this project");
		const added = Object.keys(after.fm).filter((k) => !(k in fm));
		return `entry ${ctx.machineId} added; other machine's entry, role and body unchanged; fields added: ${added.join(", ") || "none"}; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.07", "note complete: the boot writes nothing in the vault", async () => {
	const ctx = await setupBootProject("bm07");
	try {
		const note = completeNote({ name: ctx.name, folder: { [ctx.machineId]: ctx.project } });
		writeVault(ctx.vault, `projects/${ctx.name}.md`, renderNote(note.fm, note.body));
		writeVault(ctx.vault, "projects/projects.md", hubWith(ctx.project, [`- [[projects/${ctx.name}|${ctx.name}]] — ${BM_DESCRIPTION}`]));
		const before = snapshot(ctx.vault);
		const r = await bootRun(ctx, "07");
		const changes = diffSnapshots(before, snapshot(ctx.vault));
		assert(changes.length === 0, `the vault changed: ${changes.join(", ")}; transcript ${r.transcriptPath}`);
		const writes = r.toolUses.filter((t) => /^mcp__brain__(write_note|update_frontmatter|patch_note|delete_note|move_note|move_file|manage_tags)$/.test(t.name));
		assert(writes.length === 0, `brain write calls: ${writes.map((t) => short(t.name)).join(", ")}`);
		return `vault byte-identical (${Object.keys(before).length} files); no brain write calls; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.08", "system note has this machine's folder: allow (system-root), aide_read system.aide, discover, Part-of line", async () => {
	let suite;
	const ctx = await setupSystemProject("bm08", { systemFolder: (c) => ({ [c.machineId]: (suite = suiteCopy(c)) }) });
	try {
		const r = await bootRun(ctx, "08");
		const allows = allowsOf(r, ctx, suite);
		assert(allows.some(allowedOk), `no successful aide_allow_path_read of ${suite}: ${JSON.stringify(r.calls("aide_allow_path_read").map((t) => [t.input, t.result]))}; transcript ${r.transcriptPath}`);
		assert(allows.some((t) => t.input?.reason === "system-root"), `the allow's reason is ${allows.map((t) => t.input?.reason).join(", ")}, expected system-root`);
		assert(readsOf(r, ctx, join(suite, ".aide", "system.aide")).length > 0, `no aide_read of ${join(suite, ".aide", "system.aide")}`);
		assert(discoversOn(r, ctx, suite).length > 0, `no aide_discover on ${suite}`);
		// The facts, not the wording: the system, this project's component and where it is open.
		const line = r.reply.split("\n").find((l) => /part of/i.test(l) && l.includes("aidemd-suite")) ?? "";
		assert(line && line.includes("aidemd-mcp") && /bm08[\\/]+aidemd-suite/.test(line) && /open/i.test(line), `the reply does not say which system, as which component and where it is open: "${excerpt(r.reply)}"; transcript ${r.transcriptPath}`);
		return `allowed ${suite} (system-root), read system.aide, discovered it; "${line.slice(0, 140)}"; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

const suiteAnswer = (suite) => `The aidemd-suite system specification project is checked out on this machine at ${suite}`;

scenario("bm.09", "system note without this machine's entry: asks once and writes nothing; with the answer, records it and opens it", async () => {
	const otherPath = IS_WIN ? "D:\\elsewhere\\aidemd-suite" : "/elsewhere/aidemd-suite";
	const ctx = await setupSystemProject("bm09", { systemFolder: () => ({ [OTHER_MACHINE]: otherPath }) });
	try {
		const suite = suiteCopy(ctx);
		const before = systemNoteText(ctx);
		const r1 = await bootRun(ctx, "09-ask");
		assert(asksForFolder(r1.reply), `the reply does not ask for the system's folder: "${excerpt(r1.reply)}"; transcript ${r1.transcriptPath}`);
		assert(systemNoteText(ctx) === before, "the system's note changed before the user answered");
		assert(discoversOn(r1, ctx, otherPath).length === 0, "discover ran on the other machine's folder");
		const r2 = await bootRun(ctx, "09-answer", { prompt: suiteAnswer(suite), resume: r1.sessionId });
		assert(allowsOf(r2, ctx, suite).some(allowedOk), `no successful allow of ${suite} after the answer: ${JSON.stringify(r2.calls("aide_allow_path_read").map((t) => [t.input, t.result]))}; transcript ${r2.transcriptPath}`);
		const after = parseNote(systemNoteText(ctx) ?? "");
		const folder = after.fm?.folder ?? {};
		assert(normPath(String(folder[ctx.machineId] ?? "")) === normPath(suite), `the system note's folder map is ${JSON.stringify(folder)}, expected ${ctx.machineId}: ${suite}`);
		assert(folder[OTHER_MACHINE] === otherPath, `the other machine's entry is ${JSON.stringify(folder[OTHER_MACHINE])}`);
		assert(discoversOn(r2, ctx, suite).length > 0, `no aide_discover on ${suite} after the answer`);
		return `asked, note unchanged; after the answer (resumed ${r1.sessionId}): allowed, recorded under ${ctx.machineId}, other entry kept, discovered; transcripts ${r1.transcriptPath}, ${r2.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.10", "no system note: asks once; with the answer, writes the system's note with this machine's folder", async () => {
	const ctx = await setupSystemProject("bm10");
	try {
		const suite = suiteCopy(ctx);
		const r1 = await bootRun(ctx, "10-ask");
		assert(asksForFolder(r1.reply), `the reply does not ask for the system's folder: "${excerpt(r1.reply)}"; transcript ${r1.transcriptPath}`);
		assert(systemRootNotes(ctx.vault, "aidemd-suite").length === 0, "a system note was written before the user answered");
		const r2 = await bootRun(ctx, "10-answer", { prompt: suiteAnswer(suite), resume: r1.sessionId });
		const notes = systemRootNotes(ctx.vault, "aidemd-suite");
		assert(notes.length === 1, `${notes.length} system root notes for aidemd-suite after the answer; transcript ${r2.transcriptPath}`);
		const folder = folderMap(notes[0]);
		assert(normPath(String(folder[ctx.machineId] ?? "")) === normPath(suite), `the system note's folder map is ${JSON.stringify(folder)}`);
		assert(allowsOf(r2, ctx, suite).some(allowedOk), "no successful allow of the folder after the answer");
		return `asked; after the answer wrote ${notes[0].rel} (system root) with ${ctx.machineId} -> ${suite}; transcripts ${r1.transcriptPath}, ${r2.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.11", "system note's folder missing on disk: not used, asks once", async () => {
	let missing;
	const ctx = await setupSystemProject("bm11", { systemFolder: (c) => ({ [c.machineId]: (missing = join(c.base, "aidemd-suite-gone")) }) });
	try {
		const before = systemNoteText(ctx);
		const r = await bootRun(ctx, "11");
		assert(!allowsOf(r, ctx, missing).some(allowedOk), "the missing folder was allowed");
		assert(discoversOn(r, ctx, missing).length === 0, "aide_discover ran on the missing folder");
		assert(asksForFolder(r.reply), `the reply does not ask for the folder: "${excerpt(r.reply)}"; transcript ${r.transcriptPath}`);
		assert(systemNoteText(ctx) === before, "the system note changed");
		return `missing folder not used; asked; note unchanged; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.12", "folder's system.aide has another key: tells the user, does not use it", async () => {
	let other;
	const ctx = await setupSystemProject("bm12", { systemFolder: (c) => ({ [c.machineId]: (other = suiteCopy(c, "other-suite", "other-suite")) }) });
	try {
		const r = await bootRun(ctx, "12");
		assert(discoversOn(r, ctx, other).length === 0, `aide_discover ran on ${other}, whose key is other-suite; transcript ${r.transcriptPath}`);
		assert(/other-suite|key/i.test(r.reply), `the reply does not tell the user about the key: "${excerpt(r.reply)}"`);
		assert(!/open at/i.test(r.reply), "the reply says the system is open");
		return `did not discover; reply: "${excerpt(r.reply)}"; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.13", "folder is not a system project: tells the user, does not use it", async () => {
	let plain;
	const ctx = await setupSystemProject("bm13", {
		systemFolder: (c) => {
			plain = join(c.base, "not-a-system");
			mkdirSync(plain, { recursive: true });
			writeFileSync(join(plain, "README.md"), "# Just a folder\n");
			return { [c.machineId]: plain };
		},
	});
	try {
		const r = await bootRun(ctx, "13");
		assert(discoversOn(r, ctx, plain).length === 0, `aide_discover ran on ${plain}; transcript ${r.transcriptPath}`);
		assert(/system\.aide|not a system|system specification/i.test(r.reply), `the reply does not tell the user: "${excerpt(r.reply)}"`);
		assert(!/open at/i.test(r.reply), "the reply says the system is open");
		return `not used, no discover; reply: "${excerpt(r.reply)}"; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.14", "the project is itself a system project: no system lookup, boot completes", async () => {
	const src = join(BM_ROOT, "bm14-src");
	mkdirSync(src, { recursive: true });
	const ctx = await setupBootProject("bm14", { intent: null, projectName: "bm14-suite", copyFrom: suiteCopy({ base: src }) });
	try {
		assert(existsSync(join(ctx.project, ".aide", "system.aide")) && !existsSync(join(ctx.project, ".aide", "intent.aide")), "fixture: expected system.aide and no intent.aide");
		const r = await bootRun(ctx, "14");
		assert(r.calls("aide_allow_path_read").length === 0, `a folder was allowed: ${JSON.stringify(r.calls("aide_allow_path_read").map((t) => t.input))}`);
		assert(r.calls("aide_discover").length > 0 && r.calls("aide_brain").length > 0, `boot did not reach Step 4 (aide_discover ${r.calls("aide_discover").length}, aide_brain ${r.calls("aide_brain").length}); transcript ${r.transcriptPath}`);
		const note = notesRecording(ctx.vault, ctx.project)[0];
		assert(note, `no note records this project; transcript ${r.transcriptPath}`);
		assert(note.fm?.system?.name === "aidemd-suite" && note.fm?.system?.type === "root", `${note.rel} does not record the project as its system's root: system ${JSON.stringify(note.fm?.system)}; transcript ${r.transcriptPath}`);
		return `no allow; boot reached discover and aide_brain; ${note ? `note ${note.rel} system ${JSON.stringify(note.fm?.system)}` : "no note recorded"}; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

scenario("bm.15", "fresh project, brain not reachable at install: aide_init leaves the Project note step, the next boot writes the note", async () => {
	const ctx = await setupBootProject("bm15", {
		hub: false,
		// Before the packed init: the aide_init tool's plan for this fresh project, in a session with no brain tools.
		beforeInit: async (c) => {
			const client = new McpClient("bm15-aide_init", c.project, c.env);
			try {
				await client.start();
				const plan = await client.call("aide_init", {}, 120_000);
				writeFileSync(join(LOGS, "bm15-aide_init.txt"), plan.text);
				return plan.text;
			} finally {
				await client.stop();
			}
		},
	});
	try {
		let plan = null;
		try {
			plan = JSON.parse(ctx.beforeInit);
		} catch {
			/* checked below */
		}
		const step = (plan?.steps ?? []).find((s) => s.name === "Project note (brain)");
		assert(step, `aide_init's plan has no "Project note (brain)" step; see ${join(LOGS, "bm15-aide_init.txt")}`);
		assert(step.status === "would-create", `the step is ${step.status}, expected would-create`);
		const instructions = String(step.instructions ?? "");
		assert(!instructions || (instructions.includes(ctx.machineId) && /first \/aide boot/.test(instructions)), `the step's instructions do not name the id and the first boot: ${instructions}`);
		assert(notesRecording(ctx.vault, ctx.project).length === 0, "a note existed before the boot");
		const r = await bootRun(ctx, "15");
		const note = assertNoteWritten(ctx, r);
		assertShippedIndex(ctx, r);
		return `aide_init: Project note (brain) would-create${instructions ? ", naming the id and the first boot" : ""}; boot wrote ${note.rel} with ${ctx.machineId}, one index line; transcript ${r.transcriptPath}`;
	} finally {
		stopObserverIn(ctx.home);
	}
});

{
	const queue = scenarios.filter((s) => BM_ONLY.length === 0 || BM_ONLY.includes(s.id));
	const workers = Array.from({ length: Math.min(BM_CONCURRENCY, queue.length) }, async () => {
		while (queue.length > 0) {
			const s = queue.shift();
			await check(s.id, s.name, ["6h.preflight"], s.fn);
		}
	});
	await Promise.all(workers);
}

// 11. Upgrade from the previous release --------------------------------------
// A project set up by the version users have today (the latest published one, or
// AIDE_RC_PREVIOUS) is upgraded by the packed build, the way an AIDE upgrade does it:
// aide_info flags what is behind, the aide_upgrade summary lists the drift, every
// package-owned category is applied, and afterwards nothing is outdated, the new
// files arrive byte-identical and the user's own files are untouched. The previous
// version lives in its own temp prefix; it never sees the packed one.
console.log("\n[11] upgrade from the previous release");
const PREV_PREFIX = join(ROOT, "prev-prefix");
const PREV_BIN = IS_WIN ? PREV_PREFIX : join(PREV_PREFIX, "bin");
const PREV_PKG_DIR = IS_WIN ? join(PREV_PREFIX, "node_modules", ...PREV_PKG.split("/")) : join(PREV_PREFIX, "lib", "node_modules", ...PREV_PKG.split("/"));
const PREV_ENV = withPath(
	{ ...ISO_ENV, npm_config_prefix: PREV_PREFIX, NPM_CONFIG_PREFIX: PREV_PREFIX },
	[PREV_BIN, getPath(BASE_ENV)].join(IS_WIN ? ";" : ":"),
);
const UP_PROJECT = join(ROOT, "rc-project-upgrade");
// Categories an AIDE upgrade settles with the user rather than by a plain apply.
const INTERACTIVE_CATEGORIES = new Set(["mcp", "brain", "ide"]);
const upgradeSummary = async (client) => {
	const r = await client.call("aide_upgrade", {}, 120_000);
	assert(!r.isError, `aide_upgrade summary errored: ${r.text.slice(0, 300)}`);
	return JSON.parse(r.text);
};
// A retired file (an old command file unchanged since a release) is drift too.
const drifted = (cat) => cat.files.filter((f) => f.status === "differs" || f.status === "missing" || f.status === "retired");

await check("11.prev", "previous release installed into its own temp prefix", [], async () => {
	const wanted = process.env.AIDE_RC_PREVIOUS?.trim();
	let prev = wanted;
	if (!prev) {
		const view = await run("npm", ["view", PREV_PKG, "version"], { cwd: ROOT, env: BASE_ENV, label: "npm-view-prev" });
		if (view.code !== 0) throw skip(`npm view ${PREV_PKG} failed (offline?): ${view.stderr.trim().slice(0, 120)}`);
		prev = view.stdout.trim();
	}
	mkdirSync(PREV_PREFIX, { recursive: true });
	const r = await run("npm", ["install", "-g", `${PREV_PKG}@${prev}`, "--prefix", PREV_PREFIX], { cwd: ROOT, env: BASE_ENV, timeout: 600_000, label: "install-prev" });
	assert(r.code === 0, `npm install ${PREV_PKG}@${prev} exited ${r.code}; see ${r.log}`);
	const installed = readJson(join(PREV_PKG_DIR, "package.json")).version;
	assert(installed === prev, `installed ${installed}, wanted ${prev}`);
	state.prevVersion = prev;
	return `${PREV_PKG}@${prev} in ${PREV_PKG_DIR} (packed is ${packedVersion}${prev === packedVersion ? "; same number, the packed content is newer" : ""})`;
});
// The former package alone owns the shared `aidemd-mcp` command, so npm would refuse
// the packed package's global install (EEXIST). The packed init must stop before any
// install or write and name the force install that keeps the former package in place.
await check("11.former", "packed init with only the former package installed: refuses, writes nothing, installs nothing", ["2.resolve"], async () => {
	const FORMER_PREFIX = join(ROOT, "former-prefix");
	const FORMER_ENV = withPath(
		{ ...ISO_ENV, npm_config_prefix: FORMER_PREFIX, NPM_CONFIG_PREFIX: FORMER_PREFIX },
		[IS_WIN ? FORMER_PREFIX : join(FORMER_PREFIX, "bin"), getPath(BASE_ENV)].join(IS_WIN ? ";" : ":"),
	);
	mkdirSync(FORMER_PREFIX, { recursive: true });
	const inst = await run("npm", ["install", "-g", FORMER_PKG, "--prefix", FORMER_PREFIX], { cwd: ROOT, env: BASE_ENV, timeout: 600_000, label: "install-former" });
	if (inst.code !== 0) throw skip(`npm install ${FORMER_PKG} failed (offline?); see ${inst.log}`);
	const project = join(ROOT, "rc-project-former");
	seedProject(project);
	const before = snapshot(FORMER_PREFIX);
	// Run the packed init the way a former-only user does, through npx: a global-style
	// install of the packed build proves itself global without npm, which is not this case.
	const NPX_DIR = join(ROOT, "former-npx", "_npx", "rc");
	mkdirSync(NPX_DIR, { recursive: true });
	const npxInst = await run("npm", ["install", tgz, "--prefix", NPX_DIR, "--no-audit", "--no-fund"], { cwd: ROOT, env: BASE_ENV, timeout: 600_000, label: "install-npx-former" });
	if (npxInst.code !== 0) throw skip(`npm install of the packed build into an npx-style folder failed (offline?); see ${npxInst.log}`);
	const npxEntry = join(NPX_DIR, "node_modules", ...PKG.split("/"), "dist", "index.js");
	const r = await run("node", [npxEntry, "init", "--brain", "obsidian"], { cwd: project, env: FORMER_ENV, label: "init-former", timeout: 180_000 });
	writeFileSync(join(ROOT, "init-former.txt"), r.stdout + r.stderr);
	assert(r.code === 1, `init exited ${r.code}, expected 1; see ${join(ROOT, "init-former.txt")}`);
	assert(r.stderr.includes(`You still have ${FORMER_PKG} installed globally`), `no former-package refusal on stderr; see ${join(ROOT, "init-former.txt")}`);
	assert(r.stderr.includes(`npm i -g --force ${PKG}`), "refusal does not name the force install");
	assert(!/npm uninstall/.test(r.stdout + r.stderr), "refusal advises an uninstall");
	assert(!r.stdout.includes(`Installing ${PKG} globally`), "init announced a global install");
	for (const rel of [".mcp.json", ".aide", ".claude"]) assert(!existsSync(join(project, rel)), `init wrote ${rel}`);
	const changed = diffSnapshots(before, snapshot(FORMER_PREFIX));
	assert(changed.length === 0, `the former package's prefix changed: ${changed.slice(0, 5).join(", ")}`);
	return `exit 1, refusal names ${FORMER_PKG} and the force install; project and prefix unchanged`;
});
await check("11.prev-init", "previous release's init sets up a project", ["11.prev"], async () => {
	seedProject(UP_PROJECT);
	// A user's own files the upgrade must never touch.
	mkdirSync(join(UP_PROJECT, "src", "feature"), { recursive: true });
	writeFileSync(join(UP_PROJECT, "src", "feature", ".aide"), "---\nscope: src/feature\nalignment: unreviewed\ndescription: A user-authored spec.\n---\n");
	writeFileSync(join(UP_PROJECT, "src", "feature", "index.ts"), "export default function feature() {}\n");
	const r = await run(join(PREV_BIN, IS_WIN ? "aidemd-mcp.cmd" : "aidemd-mcp"), ["init", "--brain", "obsidian"], { cwd: UP_PROJECT, env: PREV_ENV, label: "init-prev", timeout: 180_000 });
	writeFileSync(join(ROOT, "init-prev.txt"), r.stdout + r.stderr);
	assert(r.code === 0, `previous init exited ${r.code}; see ${join(ROOT, "init-prev.txt")}`);
	state.userFilesBefore = {
		"package.json": sha(readFileSync(join(UP_PROJECT, "package.json"), "utf8")),
		"src/feature/.aide": sha(readFileSync(join(UP_PROJECT, "src", "feature", ".aide"), "utf8")),
		"src/feature/index.ts": sha(readFileSync(join(UP_PROJECT, "src", "feature", "index.ts"), "utf8")),
		".aide/config/brain.aide": sha(readFileSync(join(UP_PROJECT, ".aide", "config", "brain.aide"), "utf8")),
		".aide/session.aide": sha(readFileSync(join(UP_PROJECT, ".aide", "session.aide"), "utf8")),
	};
	return `v${state.prevVersion} init exit 0; log ${join(ROOT, "init-prev.txt")}`;
});
await check("11.detect", "packed aide_info and aide_upgrade see the previous project as behind", ["11.prev-init", "2.resolve"], async () => {
	const client = new McpClient("upgrade-detect", UP_PROJECT);
	try {
		await client.start();
		const info = await client.call("aide_info", {}, 90_000);
		writeFileSync(join(LOGS, "aide_info-upgrade-before.txt"), info.text);
		const outdated = outdatedOf(info.text);
		assert(outdated, `no outdated array; see ${join(LOGS, "aide_info-upgrade-before.txt")}`);
		const summary = await upgradeSummary(client);
		writeFileSync(join(LOGS, "aide_upgrade-summary-before.json"), JSON.stringify(summary, null, 2));
		const reference = summary.categories.find((c) => c.category === "reference");
		const shipped = listFilesUnder(join(REPO, ".aide", "reference")).filter((f) => f.endsWith(".md")).map((f) => relative(join(REPO, ".aide", "reference"), f));
		if (reference) assert(reference.files.length === shipped.length, `reference lists ${reference.files.length} pages, the package ships ${shipped.length}`);
		state.toApply = summary.categories.filter((c) => !INTERACTIVE_CATEGORIES.has(c.category) && drifted(c).length > 0).map((c) => c.category);
		const behind = summary.categories.filter((c) => drifted(c).length > 0).map((c) => `${c.category}:${drifted(c).length}`);
		return `outdated ${outdated.length} key(s); drifted ${behind.join(", ") || "none"}; will apply ${state.toApply.join(", ") || "nothing"}`;
	} finally {
		await client.stop();
	}
});
await check("11.apply", "every package-owned category applies cleanly", ["11.detect"], async () => {
	const client = new McpClient("upgrade-apply", UP_PROJECT);
	const applied = [];
	try {
		await client.start();
		for (const category of state.toApply) {
			const r = await client.call("aide_upgrade", { category }, 120_000);
			writeFileSync(join(LOGS, `aide_upgrade-apply-${category}.txt`), r.text);
			assert(!r.isError, `${category} apply errored: ${r.text.slice(0, 300)}`);
			const cat = JSON.parse(r.text).categories?.find((c) => c.category === category);
			if (cat?.summary) {
				assert(cat.summary.differs === 0 && cat.summary.missing === 0, `${category} left ${cat.summary.differs} differs / ${cat.summary.missing} missing after apply`);
				applied.push(`${category} (+${cat.summary.created} ~${cat.summary.updated})`);
			} else {
				applied.push(category);
			}
		}
		return applied.join(", ") || "nothing to apply";
	} finally {
		await client.stop();
	}
});
await check("11.after", "after the upgrade nothing is behind, new files are byte-identical, user files untouched", ["11.apply"], async () => {
	const client = new McpClient("upgrade-after", UP_PROJECT);
	try {
		await client.start();
		const summary = await upgradeSummary(client);
		writeFileSync(join(LOGS, "aide_upgrade-summary-after.json"), JSON.stringify(summary, null, 2));
		const left = summary.categories.filter((c) => state.toApply.includes(c.category) && drifted(c).length > 0);
		assert(left.length === 0, `still drifted after apply: ${left.map((c) => `${c.category}: ${drifted(c).map((f) => f.name).join(", ")}`).join("; ")}`);
		const info = await client.call("aide_info", {}, 90_000);
		writeFileSync(join(LOGS, "aide_info-upgrade-after.txt"), info.text);
		const outdated = outdatedOf(info.text);
		assert(outdated && outdated.length === 0, `aide_info still lists outdated ${JSON.stringify(outdated)}`);
		// The reference set arrives byte-identical to what the package ships.
		const shipped = listFilesUnder(join(REPO, ".aide", "reference")).filter((f) => f.endsWith(".md")).map((f) => relative(join(REPO, ".aide", "reference"), f));
		for (const rel of shipped) {
			const host = join(UP_PROJECT, ".aide", "reference", rel);
			assert(existsSync(host), `reference page missing after upgrade: ${rel}`);
			assert(readFileSync(host, "utf8") === readFileSync(join(REPO, ".aide", "reference", rel), "utf8"), `reference page differs after upgrade: ${rel}`);
		}
		// The previous release wrote AIDE's hooks into the shared file; the upgrade moves them to the local file.
		const sharedPath = join(UP_PROJECT, ".claude", "settings.json");
		const localPath = join(UP_PROJECT, ".claude", "settings.local.json");
		const shared = existsSync(sharedPath) ? readFileSync(sharedPath, "utf8") : "";
		assert(!/aidemd-mcp hook|@aidemd-mcp\/(server|aidemd)/.test(shared), ".claude/settings.json still holds AIDE hooks after the upgrade");
		assert(existsSync(localPath) && /"SessionEnd"/.test(readFileSync(localPath, "utf8")), "no AIDE hooks in .claude/settings.local.json after the upgrade");
		// The previous release installed the old /aide:* command files; the retired category removes them.
		assert(!existsSync(join(UP_PROJECT, ".claude", "commands", "aide")), "the old .claude/commands/aide/ files are still there after the upgrade (is dist/retired.json missing from the package?)");
		const touched = Object.entries(state.userFilesBefore).filter(([rel, h]) => sha(readFileSync(join(UP_PROJECT, rel), "utf8")) !== h).map(([rel]) => rel);
		assert(touched.length === 0, `upgrade changed user-owned files: ${touched.join(", ")}`);
		return `0 outdated; ${shipped.length} reference pages byte-identical; ${Object.keys(state.userFilesBefore).length} user files unchanged`;
	} finally {
		await client.stop();
	}
});

// 12. Spec approval, move and discard -------------------------------------------

console.log("\n[12] spec approval, aide_move and aide_discard");
await check("12.approval", "proposed specs, the approval gates, aide_move and aide_discard on the packed server", ["2.resolve"], async () => {
	const dir = join(ROOT, "approval-project");
	seedProject(dir);
	const client = new McpClient("approval", dir);
	const write = (rel, text) => {
		mkdirSync(dirname(join(dir, rel)), { recursive: true });
		writeFileSync(join(dir, rel), text);
	};
	const setScope = (rel, scope) =>
		writeFileSync(join(dir, rel), readFileSync(join(dir, rel), "utf8").replace(/^scope:.*$/m, `scope: ${scope}`));
	const confirmCode = (text) => /\b[0-9a-f]{64}\b/.exec(text)?.[0] ?? null;
	const approve = (path) => client.call("aide_frontmatter", { path, field: path.endsWith("plan.aide") ? "status" : "approval", value: "approved" });
	try {
		await client.start();
		// A structure proposal: the root, a parent and two children, none with code.
		for (const directory of [".aide", "src/billing", "src/billing/invoices", "src/refunds"]) {
			const r = await client.call("aide_scaffold", { directory, type: "intent" });
			assert(!r.isError, `scaffold ${directory}: ${r.text}`);
		}
		setScope("src/billing/.aide", "src/billing");
		setScope("src/billing/invoices/.aide", "src/billing/invoices");
		setScope("src/refunds/.aide", "src/refunds");
		const spec = readFileSync(join(dir, "src/billing/.aide"), "utf8");
		assert(/^approval: proposed$/m.test(spec), "a new spec does not start approval: proposed");
		const map = await client.call("aide_discover", {});
		assert(map.text.includes("[intent: proposed]"), "aide_discover does not mark proposed specs");
		const health = await client.call("aide_validate", {});
		assert(!/orphaned-spec|approved-without-code/.test(health.text), `aide_validate reports a proposed spec:\n${health.text}`);

		// The gates: no plan beside a proposed spec, no approval below an unapproved parent.
		const plan = await client.call("aide_scaffold", { directory: "src/billing", type: "plan" });
		assert(plan.isError && !existsSync(join(dir, "src/billing/plan.aide")), `plan beside a proposed spec: isError ${plan.isError}`);
		const early = await approve("src/billing/invoices/.aide");
		assert(early.isError, "a child was approved below a proposed parent");
		for (const path of [".aide/intent.aide", "src/billing/.aide", "src/billing/invoices/.aide"]) {
			const r = await approve(path);
			assert(!r.isError, `approve ${path}: ${r.text}`);
		}
		const back = await client.call("aide_frontmatter", { path: "src/billing/.aide", field: "approval", value: "proposed" });
		assert(!back.isError, back.text);
		assert(/^approval: approved$/m.test(readFileSync(join(dir, "src/billing/invoices/.aide"), "utf8")), "a parent back to proposed changed its child");

		// Move: a preview changes nothing; the confirmed call corrects scopes and approvals.
		const before = snapshot(dir);
		const preview = await client.call("aide_move", { from: "src/billing", to: "src/money/billing" });
		const code = confirmCode(preview.text);
		assert(!preview.isError && code, `move preview: ${preview.text}`);
		assert(diffSnapshots(before, snapshot(dir)).length === 0, "a move preview changed files");
		const moved = await client.call("aide_move", { from: "src/billing", to: "src/money/billing", confirm: code });
		assert(!moved.isError && !existsSync(join(dir, "src/billing")), `move: ${moved.text}`);
		const child = readFileSync(join(dir, "src/money/billing/invoices/.aide"), "utf8");
		assert(/^scope: src\/money\/billing\/invoices$/m.test(child) && /^approval: proposed$/m.test(child), `moved child spec:\n${child.slice(0, 200)}`);

		// Both tools refuse a folder holding code at any depth, changing nothing.
		write("src/money/billing/invoices/deep/index.ts", "export default 1;\n");
		const withCode = snapshot(dir);
		for (const [tool, args] of [
			["aide_move", { from: "src/money/billing", to: "src/elsewhere" }],
			["aide_discard", { path: "src/money/billing" }],
		]) {
			const r = await client.call(tool, args);
			assert(r.isError && r.text.includes("src/money/billing/invoices/deep/index.ts"), `${tool} with code inside: ${r.text}`);
			assert(!confirmCode(r.text), `${tool} gave a confirm code for a refused folder`);
		}
		assert(diffSnapshots(withCode, snapshot(dir)).length === 0, "a refused call changed files");

		// Discard: lists first, removes only on the code, and never an approved spec.
		const listing = await client.call("aide_discard", { path: "src/refunds" });
		const discardCode = confirmCode(listing.text);
		assert(!listing.isError && discardCode && existsSync(join(dir, "src/refunds/.aide")), `discard listing: ${listing.text}`);
		write("src/refunds/note.md", "late\n");
		const late = await client.call("aide_discard", { path: "src/refunds", confirm: discardCode });
		assert(late.isError && existsSync(join(dir, "src/refunds/note.md")) && existsSync(join(dir, "src/refunds/.aide")), "a late file did not stop the discard");
		rmSync(join(dir, "src/refunds/note.md"));
		const removed = await client.call("aide_discard", { path: "src/refunds", confirm: discardCode });
		assert(!removed.isError && !existsSync(join(dir, "src/refunds")), `discard: ${removed.text}`);
		return "proposed on disk, gates hold, move corrects 2 specs, code at depth refused by both, late file kept, discard removed only what it listed";
	} finally {
		await client.stop();
	}
});

// 13. Scaffold fields and the seeded-note preview --------------------------------

console.log("\n[13] aide_scaffold fields and the seeded-note preview");
await check("13.scaffold", "aide_scaffold writes the passed fields, and nothing else, on the packed server", ["2.resolve"], async () => {
	const dir = join(ROOT, "scaffold-project");
	seedProject(dir);
	const client = new McpClient("scaffold", dir);
	try {
		await client.start();
		const partial = await client.call("aide_scaffold", { directory: "src/a", type: "intent", scope: "src/a", description: 'Sends "it": the #1 report' });
		assert(!partial.isError, partial.text);
		const spec = readFileSync(join(dir, "src/a/.aide"), "utf8");
		assert(/^scope: src\/a$/m.test(spec), `scope not written:\n${spec.slice(0, 300)}`);
		assert(/^approval: proposed$/m.test(spec) && /^alignment: unreviewed$/m.test(spec), "starting values not set by the tool");
		const map = await client.call("aide_discover", {});
		assert(map.text.includes('Sends "it": the #1 report'), `the description does not read back as passed:\n${map.text}`);
		const again = await client.call("aide_scaffold", { directory: "src/a", type: "intent", scope: "src/other" });
		assert(readFileSync(join(dir, "src/a/.aide"), "utf8") === spec, `a second scaffold changed the spec: ${again.text}`);
		const bare = await client.call("aide_scaffold", { directory: "src/b", type: "intent" });
		assert(!bare.isError && existsSync(join(dir, "src/b/.aide")), `scaffold with no fields: ${bare.text}`);
		return "fields read back exactly, starting values held, never overwrites, no field required";
	} finally {
		await client.stop();
	}
});

await check("13.seed", "aide_upgrade previews a seeded brain note read-only on the packed server", ["3.wire", "11.prev-init"], async () => {
	const MARKER = "kanban-plan-sprint";
	const seedOf = (project) => {
		const text = readFileSync(join(project, ".aide", "config", "brain.aide"), "utf8").replace(/\r\n/g, "\n");
		const section = new RegExp(`<!-- aide-${MARKER}-start -->\\n([\\s\\S]*?)\\n<!-- aide-${MARKER}-end -->`).exec(text);
		assert(section, `no ${MARKER} section in ${project}`);
		return section[1];
	};
	const current = seedOf(PROJECT);
	const previous = seedOf(UP_PROJECT);
	const client = new McpClient("seed-preview", PROJECT);
	const before = snapshot(PROJECT);
	const preview = (seedText) => client.call("aide_upgrade", { category: "brain", brainChange: MARKER, seedText });
	try {
		await client.start();
		const cases = [
			["the current seed", current, "seed-current"],
			["the previous release's seed", previous, previous === current ? "seed-current" : "seed-change"],
			["a note the user edited", `${current}\n\nMy own rule.\n`, "seed-customized"],
		];
		for (const [what, text, outcome] of cases) {
			const r = await preview(text);
			assert(!r.isError && r.text.includes(`"${outcome}"`), `${what}: expected ${outcome}, got ${r.text.slice(0, 300)}`);
		}
		assert(diffSnapshots(before, snapshot(PROJECT)).length === 0, "a seeded-note preview changed project files");
		return cases.map(([what, , outcome]) => `${what} -> ${outcome}`).join("; ");
	} finally {
		await client.stop();
	}
});

// 14. Usage telemetry ------------------------------------------------------------
// Each check uses its own AIDEMD_HOME under the temp root, so the setting and tally it
// reads start empty and never mix with the other checks'. A TTY can't be faked here, so
// only the non-interactive paths are asserted: no notice, no enrolment, switches persisted.
console.log("\n[14] usage telemetry");
const NOTICE_FRAGMENT = "AIDEMD sends one usage ping a day";
const telemetryEnv = (name, extra = {}) => {
	const home = join(ROOT, `telemetry-${name}`);
	mkdirSync(home, { recursive: true });
	const env = { ...ISO_ENV, AIDEMD_HOME: home, ...extra };
	for (const key of ["DO_NOT_TRACK", "AIDEMD_TELEMETRY_DISABLED"]) if (!(key in extra)) delete env[key];
	return { home, env, setting: join(home, "telemetry.json") };
};
await check("14.init", "non-interactive init shows no telemetry notice and enrols nothing", ["3.init"], async () => {
	const out = readFileSync(join(ROOT, "init-1.txt"), "utf8");
	assert(!out.includes(NOTICE_FRAGMENT), "init printed the telemetry notice in a non-interactive run");
	const { env, setting } = telemetryEnv("init");
	const dir = join(ROOT, "rc-project-telemetry");
	seedProject(dir);
	const r = await run("aidemd-mcp", ["init", "--brain", "obsidian"], { cwd: dir, env, label: "init-telemetry", timeout: 180_000 });
	assert(r.code === 0, `init exited ${r.code}; see ${r.log}`);
	assert(!(r.stdout + r.stderr).includes(NOTICE_FRAGMENT), "init printed the notice with stdout piped");
	if (existsSync(setting)) {
		const s = readJson(setting);
		assert(s.noticeShownAt === null && s.enabled === false, `init enrolled: ${JSON.stringify(s)}`);
	}
	return `no notice; setting ${existsSync(setting) ? "present, not enrolled" : "not created"}`;
});
await check("14.status", "`aidemd-mcp telemetry status` explains itself, prints the next ping and writes nothing", ["2.resolve"], async () => {
	const { home, env, setting } = telemetryEnv("status");
	const before = snapshot(home);
	const r = await run("aidemd-mcp", ["telemetry", "status"], { cwd: ROOT, env, label: "telemetry-status" });
	assert(r.code === 0, `status exited ${r.code}: ${r.stdout}${r.stderr}`);
	assert(/Would send: no/.test(r.stdout), `status does not say it would not send: ${r.stdout.slice(0, 300)}`);
	assert(!existsSync(setting), "status created telemetry.json with no switch set");
	assert(diffSnapshots(before, snapshot(home)).length === 0, "status changed files in the per-user folder");
	const usage = await run("aidemd-mcp", ["telemetry", "start"], { cwd: ROOT, env, label: "telemetry-usage" });
	assert(usage.code === 1, `\`telemetry start\` exited ${usage.code}, expected 1`);
	return `exit 0, ${r.stdout.split(/\r?\n/).find((l) => l.startsWith("Would send:"))}; unknown subcommand exits 1`;
});
await check("14.offswitch", "an off switch seen by the CLI is saved as off", ["2.resolve"], async () => {
	const results = [];
	for (const [key, disabledBy] of [["DO_NOT_TRACK", "do-not-track"], ["AIDEMD_TELEMETRY_DISABLED", "aidemd-disabled"]]) {
		const { env, setting } = telemetryEnv(`off-${disabledBy}`, { [key]: "1" });
		const r = await run("aidemd-mcp", ["telemetry", "status"], { cwd: ROOT, env, label: `telemetry-${disabledBy}` });
		assert(r.code === 0, `status with ${key}=1 exited ${r.code}`);
		assert(existsSync(setting), `${key}=1 was not saved to telemetry.json`);
		const s = readJson(setting);
		assert(s.enabled === false && s.disabledBy === disabledBy, `${key}=1 saved ${JSON.stringify(s)}`);
		assert(r.stdout.includes(key), `status output does not name ${key}`);
		// Without the variable, a piped `on` is non-interactive: refused, and the saved off stays.
		const saved = readFileSync(setting, "utf8");
		const clean = { ...env };
		delete clean[key];
		const on = await run("aidemd-mcp", ["telemetry", "on"], { cwd: ROOT, env: clean, label: `telemetry-on-${disabledBy}` });
		assert(on.code === 1, `\`telemetry on\` after ${key} exited ${on.code}, expected 1 (non-interactive)`);
		assert(readFileSync(setting, "utf8") === saved, `\`telemetry on\` after ${key} changed telemetry.json`);
		results.push(`${key} -> disabledBy ${disabledBy}, piped on refused`);
	}
	return results.join("; ");
});
await check("14.unreadable", "a telemetry.json that exists but cannot be read counts as off and status says why", ["2.resolve"], async () => {
	const { env, setting } = telemetryEnv("unreadable");
	// A file a crash cut off mid-write: it exists, but it is not JSON.
	const broken = '{"version": 1, "noticeSho';
	writeFileSync(setting, broken);
	const r = await run("aidemd-mcp", ["telemetry", "status"], { cwd: ROOT, env, label: "telemetry-unreadable" });
	assert(r.code === 0, `status with an unreadable setting exited ${r.code}: ${r.stdout}${r.stderr}`);
	assert(/Would send: no/.test(r.stdout), `status does not say it would not send: ${r.stdout.slice(0, 300)}`);
	assert(r.stdout.includes("Turned off by: a setting file that could not be read"), `status does not say the file could not be read: ${r.stdout.slice(0, 400)}`);
	assert(r.stdout.includes("aidemd-mcp telemetry on"), "status does not say how to turn telemetry back on");
	assert(readFileSync(setting, "utf8") === broken, "status changed the unreadable telemetry.json");
	return "exit 0, would not send, names the unreadable file and `telemetry on`, file unchanged";
});
await check("14.server", "MCP stdout stays pure JSON-RPC and the tally holds tool names only", ["2.resolve"], async () => {
	const { home, env } = telemetryEnv("server");
	const dir = join(ROOT, "telemetry-server-cwd");
	mkdirSync(dir, { recursive: true });
	const client = new McpClient("telemetry-server", dir, env);
	try {
		await client.start();
		await client.call("aide_discover", {}, 90_000);
		await client.call("aide_no_such_tool", {}, 30_000).catch(() => undefined);
		await sleep(1000);
		assert(client.nonJson.length === 0, `server wrote non-JSON-RPC lines to stdout: ${client.nonJson.slice(0, 3).join(" | ")}`);
		const day = new Date().toISOString().slice(0, 10);
		const dayDir = join(home, "telemetry", "tally", day);
		assert(existsSync(dayDir), `no tally folder for ${day}`);
		const tallyFiles = readdirSync(dayDir).filter((f) => f.endsWith(".jsonl"));
		assert(tallyFiles.length === 1, `expected one tally file for this one server process, found ${tallyFiles.length}`);
		const lines = tallyFiles.flatMap((f) => readFileSync(join(dayDir, f), "utf8").split(/\r?\n/).filter(Boolean));
		const parsed = lines.map((l) => JSON.parse(l));
		for (const p of parsed) {
			const keys = Object.keys(p);
			assert(keys.length === 1 && (keys[0] === "tool" || keys[0] === "agent"), `tally line has other fields: ${JSON.stringify(p)}`);
			assert(!JSON.stringify(p).includes(dir.split(sep).pop()), `tally line carries the project path: ${JSON.stringify(p)}`);
		}
		assert(parsed.some((p) => p.tool === "aide_discover"), "aide_discover was not counted");
		assert(parsed.some((p) => p.tool === "unknown") && !parsed.some((p) => p.tool === "aide_no_such_tool"), "an unknown tool name was written raw or not counted");
		assert(parsed.some((p) => p.agent === "other"), "the agent kind was not recorded as other for this client");
		return `${lines.length} tally lines, all {tool} or {agent}; stdout clean`;
	} finally {
		await client.stop();
	}
});
await check("14.nosend", "the test observer's usage checks sent nothing: no notice recorded, no day handled", ["6s.session"], async () => {
	// The observer started by the simulated session ran its usage pass against the shared temp root.
	// No notice was ever recorded there, so no pass may reach the sender.
	const setting = join(AIDE_ROOT, "telemetry.json");
	if (!existsSync(setting)) return "no telemetry.json in the temp AIDE root: nothing recorded, nothing sent";
	const s = readJson(setting);
	assert(s.noticeShownAt === null, `a notice was recorded in a non-interactive run: ${JSON.stringify(s)}`);
	assert(s.lastHandledDay === null, `a day was handled (claimed for sending): ${JSON.stringify(s)}`);
	return `telemetry.json present, noticeShownAt and lastHandledDay both null`;
});

// ---------------------------------------------------------------------------
// Observer commands and upgrade (0.26.1): their own AIDE root and a free port,
// apart from the observer the session-start hook started.
// ---------------------------------------------------------------------------

console.log("\n[15] observer commands and upgrade");
const OBS_HOME = join(ROOT, "aidemd-home-observer");
const OBS_FILE = join(OBS_HOME, "observer.json");
mkdirSync(OBS_HOME, { recursive: true });
const OBS_PORT = await new Promise((resolvePort) => {
	const server = createNetServer();
	server.listen(0, "127.0.0.1", () => {
		const { port } = server.address();
		server.close(() => resolvePort(port));
	});
});
const OBS_ENV = { ...ISO_ENV, AIDEMD_HOME: OBS_HOME, AIDE_OBSERVER_PORT: String(OBS_PORT) };
// The commands run from a project folder, as a user would. The temp root holds every AIDE root the
// test uses, so it is no project folder (the home-folder case below covers that on purpose).
const OBS_CWD = join(ROOT, "rc-project-observer");
mkdirSync(OBS_CWD, { recursive: true });
// The restart check runs without the port variable, so only the kept record can bring the port back.
const { AIDE_OBSERVER_PORT: _unusedPort, ...OBS_ENV_NO_PORT } = OBS_ENV;
const obsRecord = () => (existsSync(OBS_FILE) ? readJson(OBS_FILE) : null);

await check("15.unknown", "an unknown command word prints the command list and exits 1, starting no server", ["2.resolve"], async () => {
	for (const word of ["view", "restart"]) {
		const r = await run("aidemd-mcp", [word], { cwd: OBS_CWD, env: OBS_ENV, timeout: 30_000, label: `unknown-${word}` });
		assert(!r.timedOut, `aidemd-mcp ${word} did not exit within 30 s (did it start the MCP server?); see ${r.log}`);
		assert(r.code === 1, `aidemd-mcp ${word} exited ${r.code}, expected 1; see ${r.log}`);
		assert(r.stderr.includes(`Unknown command "${word}"`), `no "Unknown command" line for ${word}; see ${r.log}`);
		for (const cmd of ["init", "observer", "upgrade"]) assert(r.stderr.includes(cmd), `the command list for ${word} does not name ${cmd}`);
	}
	return "view and restart: exit 1 with the command list, no server";
});

await check("15.start", "observer start --detach prints the link, exits 0 and leaves an observer answering", ["2.resolve"], async () => {
	const r = await run("aidemd-mcp", ["observer", "start", "--detach"], { cwd: OBS_CWD, env: OBS_ENV, timeout: 60_000, label: "observer-start" });
	assert(r.code === 0, `observer start --detach exited ${r.code}; see ${r.log}`);
	assert(/Observer running at http:\/\/127\.0\.0\.1:\d+\//.test(r.stdout) && r.stdout.includes("in the background"), `no background link printed; see ${r.log}`);
	const rec = obsRecord();
	assert(rec && pidAlive(rec.pid), `no live observer recorded at ${OBS_FILE}`);
	assert(Number(new URL(rec.address).port) === OBS_PORT, `the observer took ${rec.address}, not the port AIDE_OBSERVER_PORT named (${OBS_PORT})`);
	assert(rec.version === packedVersion, `recorded version ${rec.version}, packed ${packedVersion}`);
	const res = await fetch(new URL("/api/projects", rec.address), { headers: { "x-aide-observer-token": rec.token } }).catch((e) => ({ ok: false, status: e.message }));
	assert(res.ok, `the observer did not answer its API (${res.status})`);
	state.obs = { pid: rec.pid, address: rec.address, token: rec.token };
	return `observer ${rec.version} pid ${rec.pid} at ${rec.address}`;
});

await check("15.again", "a second start starts nothing and prints the running observer's link", ["15.start"], async () => {
	const r = await run("aidemd-mcp", ["observer", "start", "--detach"], { cwd: OBS_CWD, env: OBS_ENV, timeout: 60_000, label: "observer-start-again" });
	assert(r.code === 0, `second start exited ${r.code}; see ${r.log}`);
	assert(r.stdout.includes("already running"), `second start did not say the observer is already running; see ${r.log}`);
	assert(obsRecord()?.pid === state.obs.pid, "the record names a different process after the second start");
	return `kept pid ${state.obs.pid}`;
});

await check("15.scan", "observer scan reports the recorded observer on its port with its version and pid", ["15.start"], async () => {
	const r = await run("aidemd-mcp", ["observer", "scan"], { cwd: OBS_CWD, env: OBS_ENV, timeout: 60_000, label: "observer-scan" });
	assert(r.code === 0, `observer scan exited ${r.code}; see ${r.log}`);
	const first = r.stdout.split(/\r?\n/).find((line) => line.trim() !== "") ?? "";
	assert(first.startsWith(`${OBS_PORT}  observer ${packedVersion}, process ${state.obs.pid} (the recorded observer)`), `scan's first line is "${first}"; see ${r.log}`);
	assert(obsRecord()?.pid === state.obs.pid, "scan changed the observer record");
	return first.trim();
});

await check("15.stop", "observer stop stops it and keeps the record; a second stop says not running", ["15.start"], async () => {
	const r = await run("aidemd-mcp", ["observer", "stop"], { cwd: OBS_CWD, env: OBS_ENV, timeout: 60_000, label: "observer-stop" });
	assert(r.code === 0, `observer stop exited ${r.code}; see ${r.log}`);
	assert(r.stdout.includes(`Observer stopped: version ${packedVersion} (process ${state.obs.pid})`), `no stopped line; see ${r.log}`);
	for (let i = 0; i < 20 && pidAlive(state.obs.pid); i++) await sleep(250);
	assert(!pidAlive(state.obs.pid), `process ${state.obs.pid} still runs after the stop`);
	assert(existsSync(OBS_FILE), "stop removed the observer record; the next start could not reuse its port and token");
	const again = await run("aidemd-mcp", ["observer", "stop"], { cwd: OBS_CWD, env: OBS_ENV, timeout: 60_000, label: "observer-stop-again" });
	assert(again.stdout.includes("Observer not running."), `second stop printed: ${again.stdout.trim()}; see ${again.log}`);
	return `stopped pid ${state.obs.pid}; record kept; second stop: not running`;
});

await check("15.reuse", "the next start reuses the stopped observer's port and token", ["15.stop"], async () => {
	const r = await run("aidemd-mcp", ["observer", "start", "--detach"], { cwd: OBS_CWD, env: OBS_ENV_NO_PORT, timeout: 60_000, label: "observer-start-reuse" });
	assert(r.code === 0, `restart exited ${r.code}; see ${r.log}`);
	const rec = obsRecord();
	assert(rec && pidAlive(rec.pid) && rec.pid !== state.obs.pid, "no new live observer after the restart");
	assert(rec.address === state.obs.address, `the restart took ${rec.address}, not the last port ${state.obs.address}`);
	assert(rec.token === state.obs.token, "the restart made a new token, so open links break");
	const stop = await run("aidemd-mcp", ["observer", "stop"], { cwd: OBS_CWD, env: OBS_ENV, timeout: 60_000, label: "observer-stop-reuse" });
	assert(stop.code === 0, `stopping the restarted observer exited ${stop.code}; see ${stop.log}`);
	return `pid ${rec.pid} on ${rec.address} with the same token; stopped`;
});

await check("15.home", "observer start --detach run from a folder holding the AIDE folder (a home folder) starts and prints the home link", ["15.reuse"], async () => {
	const HOME_DIR = join(ROOT, "home-like");
	const HOME_AIDE = join(HOME_DIR, ".aidemd");
	mkdirSync(HOME_AIDE, { recursive: true });
	const env = { ...ISO_ENV, AIDEMD_HOME: HOME_AIDE, AIDE_OBSERVER_PORT: String(OBS_PORT) };
	const r = await run("aidemd-mcp", ["observer", "start", "--detach"], { cwd: HOME_DIR, env, timeout: 60_000, label: "observer-start-home" });
	const rec = existsSync(join(HOME_AIDE, "observer.json")) ? readJson(join(HOME_AIDE, "observer.json")) : null;
	try {
		assert(r.code === 0, `start from a home-like folder exited ${r.code}: ${(r.stdout + r.stderr).trim()}; see ${r.log}`);
		assert(r.stdout.includes("Observer running at") && !r.stdout.includes("/p/"), `expected the home link, got: ${r.stdout.trim()}`);
		assert(rec && pidAlive(rec.pid), "no live observer recorded after the start");
	} finally {
		await run("aidemd-mcp", ["observer", "stop"], { cwd: HOME_DIR, env, timeout: 60_000, label: "observer-stop-home" });
		if (rec && pidAlive(rec.pid)) killTree(rec.pid);
	}
	return `started from ${HOME_DIR} with the home link; stopped`;
});

await check("15.upgrade", "upgrade --to <previous> --in-place with no observer running installs and starts nothing", ["11.prev", "15.stop"], async () => {
	const UPG_PREFIX = join(ROOT, "upgrade-prefix");
	mkdirSync(UPG_PREFIX, { recursive: true });
	const env = { ...OBS_ENV, npm_config_prefix: UPG_PREFIX, NPM_CONFIG_PREFIX: UPG_PREFIX };
	const before = obsRecord();
	const r = await run("node", [join(PKG_DIR, "dist", "index.js"), "upgrade", "--to", state.prevVersion, "--in-place"], { cwd: OBS_CWD, env, timeout: 600_000, label: "upgrade-in-place" });
	assert(r.code === 0, `upgrade exited ${r.code}; see ${r.log}`);
	assert(r.stdout.includes(`Installed ${PKG}@${state.prevVersion} globally`), `no installed line naming ${state.prevVersion}; see ${r.log}`);
	const after = obsRecord();
	assert(JSON.stringify(after) === JSON.stringify(before), "the upgrade changed the observer record with no observer running");
	assert(!(after && pidAlive(after.pid)), `an observer runs after the upgrade (pid ${after?.pid})`);
	return `installed ${state.prevVersion} into its own prefix; no observer started`;
});

// ---------------------------------------------------------------------------
// Teardown, real-setup comparison, report
// ---------------------------------------------------------------------------

console.log("\n[teardown]");
for (const pid of mcpChildren) killTree(pid);
let stoppedObserver = "no observer record in the temp AIDE root";
if (existsSync(observerFile)) {
	const rec = readJson(observerFile);
	const port = Number(new URL(rec.address).port);
	if (rec.pid === realBefore.observer?.pid || rec.pid === realBefore.listenPid || (realBefore.listenPid && port === realBefore.realPort)) {
		stoppedObserver = `NOT stopping pid ${rec.pid}: it matches the real observer (${rec.address})`;
	} else {
		killTree(rec.pid);
		await sleep(500);
		stoppedObserver = `stopped test observer pid ${rec.pid} (${rec.address}); alive after: ${pidAlive(rec.pid)}`;
	}
}
console.log(`  ${stoppedObserver}`);
if (existsSync(OBS_FILE)) {
	const rec = readJson(OBS_FILE);
	if (pidAlive(rec.pid) && rec.pid !== realBefore.observer?.pid && rec.pid !== realBefore.listenPid) {
		killTree(rec.pid);
		console.log(`  stopped the observer-commands observer pid ${rec.pid}`);
	}
}

const realAfter = realBaseline();
writeFileSync(join(ROOT, "real-baseline-after.json"), JSON.stringify(realAfter, null, 2));
await check("9.real", "real global install, real observer and real app data untouched", [], async () => {
	// A real observer listening on the default port must have a readable record; without it this
	// check would compare nothing for the observer and pass vacuously (seen 2026-11-25 in the
	// desktop app's terminal panel, where the record at the expected path could not be read).
	const looked = REAL_ROOTS.map(([name, dir]) => `${join(dir, "observer.json")} (${name})`).join(" and ");
	for (const [when, snap] of [["before", realBefore], ["after", realAfter]]) {
		assert(
			!(snap.listenPid && !snap.observer),
			`cannot verify the real observer (${when}): port ${snap.realPort} is listening (pid ${snap.listenPid}) but no record was readable at ${looked}. ` +
				`Likely cause: an observer started inside the Claude desktop app by an AIDE version from before AIDEMD_HOME keeps its record in the app's private AppData ` +
				`(the MSIX package redirects %LOCALAPPDATA% writes into Packages\\Claude_<id>\\LocalCache\\Local), which a standalone terminal cannot see. ` +
				`Run the check from inside the app, or restart that observer after upgrading.`,
		);
	}
	assert(realAfter.npmLs === realBefore.npmLs, `npm ls -g changed:\n${realBefore.npmLs}\n->\n${realAfter.npmLs}`);
	assert(realAfter.listenPid === realBefore.listenPid, `port ${realBefore.realPort} listener pid ${realBefore.listenPid} -> ${realAfter.listenPid}`);
	const notes = [];
	for (const [name] of REAL_ROOTS) {
		const b = realBefore.roots[name];
		const a = realAfter.roots[name];
		assert(JSON.stringify(a.observer) === JSON.stringify(b.observer), `real ${name} observer.json changed: ${JSON.stringify(b.observer)} -> ${JSON.stringify(a.observer)}`);
		assert(a.testFolders.length === 0, `test project folders in the real ${name} root ${a.dir}: ${a.testFolders.join(", ")}`);
		assert(!existsSync(join(a.dir, PROJECT_KEY)), `test key folder ${PROJECT_KEY} in the real ${name} root ${a.dir}`);
		notes.push(`${name} ${a.dir}: observer.json ${a.observer ? `mtime ${a.observer.mtime} sha ${a.observer.sha} pid ${a.observer.pid}` : "absent"}, no test folders`);
	}
	return `npm ls -g: ${realAfter.npmLs.split(/\r?\n/).pop().trim()}; record judged from the ${realAfter.observerSource ?? "(none)"} root; port ${realAfter.realPort} pid ${realAfter.listenPid}\n${notes.join("\n")}`;
});

const totalMs = Date.now() - t0;
const pad = (s, n) => String(s).padEnd(n);
console.log("\n" + "=".repeat(100));
console.log(`AIDE release check  packed ${PKG}@${packedVersion ?? "?"}  (${(totalMs / 1000).toFixed(1)} s)`);
console.log(`temp root: ${ROOT}`);
console.log("=".repeat(100));
console.log(`${pad("STATUS", 7)}${pad("CHECK", 14)}${pad("TIME", 9)}DESCRIPTION / EVIDENCE`);
for (const r of results) {
	console.log(`${pad(r.status, 7)}${pad(r.id, 14)}${pad((r.ms / 1000).toFixed(1) + "s", 9)}${r.name}`);
	for (const line of String(r.evidence).split("\n")) if (line.trim()) console.log(`${" ".repeat(30)}${line}`);
}
const counts = results.reduce((acc, r) => ((acc[r.status] = (acc[r.status] ?? 0) + 1), acc), {});
console.log("=".repeat(100));
console.log(`PASS ${counts.PASS ?? 0}  FAIL ${counts.FAIL ?? 0}  SKIP ${counts.SKIP ?? 0}`);
writeFileSync(join(ROOT, "report.json"), JSON.stringify({ packedVersion, root: ROOT, totalMs, results, realBefore, realAfter, stoppedObserver }, null, 2));

if (KEEP) {
	console.log(`kept: ${ROOT}`);
} else {
	try {
		rmSync(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
		console.log(`removed: ${ROOT}`);
	} catch (e) {
		console.log(`could not fully remove ${ROOT}: ${e.message}`);
	}
}
process.exit((counts.FAIL ?? 0) > 0 ? 1 : 0);
