import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";
import { schema, SCHEMA_VERSION } from "@/service/session/records/shared/schema/index.js";
import type { StatusLine as SchemaStatusLine } from "@/service/session/records/shared/schema/index.js";
import {
	build,
	LOG_VERSION,
	parse,
	type StatusFields,
	type StatusLine,
} from "@/service/session/records/shared/statusLine/index.js";

const ENVELOPE = {
	v: 2,
	ts: "2026-12-06T10:00:00.000Z",
	sessionId: "c1f0a2b3-1111-4222-8333-444455556666",
	seq: 1_796_551_200_000_500,
	pid: 4242,
};

const OTHER_ID = "20261206T100000000Z-abc123";

const STARTED = { ...ENVELOPE, kind: "started", by: "hook" };
const CLOSED = { ...ENVELOPE, kind: "closed", how: "end_hook" };
const REOPENED = { ...ENVELOPE, kind: "reopened", by: "prompt" };

/** Valid and invalid values; the contract and the schema must give the same verdict on each. */
const TABLE: Array<[string, unknown]> = [
	["started by hook", STARTED],
	["started by server with a Claude id", { ...ENVELOPE, kind: "started", by: "server", claudeSessionId: OTHER_ID }],
	["started by an unknown writer", { ...STARTED, by: "agent" }],
	["started with an unsafe Claude id", { ...STARTED, claudeSessionId: "../x" }],
	["started with a numeric Claude id", { ...STARTED, claudeSessionId: 7 }],
	["started without by", { ...ENVELOPE, kind: "started" }],
	["closed by end hook", CLOSED],
	["closed by other session", { ...ENVELOPE, kind: "closed", how: "other_session", bySessionId: OTHER_ID }],
	["closed end_hook with bySessionId", { ...CLOSED, bySessionId: OTHER_ID }],
	["closed other_session without bySessionId", { ...ENVELOPE, kind: "closed", how: "other_session" }],
	["closed with an unknown how", { ...ENVELOPE, kind: "closed", how: "transcript" }],
	["closed with an unsafe bySessionId", { ...ENVELOPE, kind: "closed", how: "other_session", bySessionId: "a/b" }],
	["reopened by prompt", REOPENED],
	["reopened by tool_call", { ...REOPENED, by: "tool_call" }],
	["reopened by report", { ...REOPENED, by: "report" }],
	["reopened by session_start", { ...REOPENED, by: "session_start" }],
	["reopened by an unknown cause", { ...REOPENED, by: "timer" }],
	["version 1", { ...STARTED, v: 1 }],
	["version 3", { ...STARTED, v: 3 }],
	["no version", { ...STARTED, v: undefined }],
	["a non-ISO ts", { ...STARTED, ts: "yesterday" }],
	["a ts with an offset", { ...STARTED, ts: "2026-12-06T10:00:00.000+01:00" }],
	["an impossible date", { ...STARTED, ts: "2026-02-30T10:00:00.000Z" }],
	["a ts that is not a string", { ...STARTED, ts: 1_796_551_200_000 }],
	["an unsafe sessionId", { ...STARTED, sessionId: "../x" }],
	["a missing sessionId", { ...STARTED, sessionId: undefined }],
	["seq 0", { ...STARTED, seq: 0 }],
	["seq 1.5", { ...STARTED, seq: 1.5 }],
	["seq as a string", { ...STARTED, seq: "1" }],
	["pid 0", { ...STARTED, pid: 0 }],
	["pid -1", { ...STARTED, pid: -1 }],
	["an extra key", { ...STARTED, extra: 1 }],
	["a __proto__ key", JSON.parse('{"__proto__":1,"kind":"started","by":"hook"}')],
	["a hold line", { ...ENVELOPE, kind: "halted", holders: [{ sessionId: OTHER_ID }] }],
	["a cleared line", { ...ENVELOPE, kind: "cleared", fromClaudeSessionId: "a", toClaudeSessionId: "b" }],
	["a compacted line", { ...ENVELOPE, kind: "compacted" }],
	["a prompt line", { ...ENVELOPE, kind: "prompt", text: "go" }],
	["an unknown kind", { ...ENVELOPE, kind: "nope" }],
	["null", null],
	["an array", [STARTED]],
	["a string", "started"],
	["a number", 7],
];

const STATUS_KINDS = ["started", "closed", "reopened"];

function isStatusKind(value: unknown): boolean {
	return typeof value === "object" && value !== null && STATUS_KINDS.includes((value as { kind?: string }).kind ?? "");
}

describe("statusLine contract", () => {
	it("LOG_VERSION is the schema's SCHEMA_VERSION", () => {
		expect(LOG_VERSION).toBe(SCHEMA_VERSION);
	});

	describe("parse agrees with the zod schema on the three status kinds", () => {
		it.each(TABLE)("%s", (_name, value) => {
			const expected = schema.safeParse(value);
			const actual = parse(value);

			if (!isStatusKind(value) || !expected.success) {
				expect(actual).toBeNull();
				return;
			}
			expect(actual).toEqual(expected.data);
			expect(JSON.stringify(actual)).toBe(JSON.stringify(expected.data));
		});

		it("accepts at least one value and refuses at least one of each status kind", () => {
			for (const kind of STATUS_KINDS) {
				const ofKind = TABLE.filter(([, value]) => isStatusKind(value) && (value as { kind: string }).kind === kind);
				expect(ofKind.some(([, value]) => parse(value) !== null)).toBe(true);
				expect(ofKind.some(([, value]) => parse(value) === null)).toBe(true);
			}
		});

		it("returns a new object, not the input", () => {
			const input = { ...STARTED };
			const result = parse(input);
			expect(result).not.toBe(input);
		});

		it("never throws on a value that is not a record", () => {
			for (const value of [undefined, () => 1, new Date(), Symbol("x"), 10n]) {
				expect(() => parse(value)).not.toThrow();
				expect(parse(value)).toBeNull();
			}
		});
	});

	describe("build", () => {
		const NOW = Date.parse("2026-12-06T10:00:00.000Z");

		const FIELDS: Array<[string, Parameters<typeof build>[0]["fields"]]> = [
			["started by hook", { kind: "started", by: "hook", claudeSessionId: OTHER_ID }],
			["started by server", { kind: "started", by: "server" }],
			["closed by end hook", { kind: "closed", how: "end_hook" }],
			["closed by other session", { kind: "closed", how: "other_session", bySessionId: OTHER_ID }],
			["reopened by prompt", { kind: "reopened", by: "prompt" }],
			["reopened by session_start", { kind: "reopened", by: "session_start" }],
			["cleared", { kind: "cleared", fromClaudeSessionId: OTHER_ID, toClaudeSessionId: "claude-b" }],
			["compacted", { kind: "compacted" }],
		];

		it.each(FIELDS)("%s: the built line passes the schema, unchanged", (_name, fields) => {
			const line = build({ logId: ENVELOPE.sessionId, pid: 4242, now: NOW, fields });
			const parsed = schema.safeParse(line);

			expect(parsed.success).toBe(true);
			expect(parsed.success && JSON.stringify(parsed.data)).toBe(JSON.stringify(line));
		});

		it.each(FIELDS.filter(([, fields]) => STATUS_KINDS.includes(fields.kind)))(
			"%s: the contract parses its own output",
			(_name, fields) => {
				const line = build({ logId: ENVELOPE.sessionId, pid: 4242, now: NOW, fields });
				expect(parse(line)).toEqual(line);
			},
		);

		it("stamps the envelope: version, time, log id, pid", () => {
			const line = build({ logId: OTHER_ID, pid: 99, now: NOW, fields: { kind: "compacted" } });

			expect(line).toMatchObject({ v: 2, ts: "2026-12-06T10:00:00.000Z", sessionId: OTHER_ID, pid: 99 });
		});

		it("takes seq from the clock: the hook band without a floor, floor + 1 with one", () => {
			const hook = build({ logId: OTHER_ID, pid: 1, now: NOW, fields: { kind: "compacted" } });
			expect(hook.seq).toBeGreaterThanOrEqual(NOW * 1000 + 500);
			expect(hook.seq).toBeLessThanOrEqual(NOW * 1000 + 999);

			const server = build({ logId: OTHER_ID, pid: 1, now: NOW, floor: NOW * 1000 + 700, fields: { kind: "compacted" } });
			expect(server.seq).toBe(NOW * 1000 + 701);
		});

		it("keeps the schema's key order: envelope, kind, then the kind's fields", () => {
			const line = build({
				logId: OTHER_ID,
				pid: 1,
				now: NOW,
				fields: { kind: "started", by: "hook", claudeSessionId: "c" },
			});

			expect(Object.keys(line)).toEqual(["v", "ts", "sessionId", "seq", "pid", "kind", "by", "claudeSessionId"]);
		});
	});

	describe("types", () => {
		it("a built status line is a stored event the zod schema infers", () => {
			expectTypeOf<StatusLine>().toExtend<SchemaStatusLine>();
			expectTypeOf<StatusLine>().toExtend<z.infer<typeof schema>>();
			expectTypeOf<StatusFields["kind"]>().toEqualTypeOf<"started" | "closed" | "reopened">();
		});
	});
});

describe("statusLine import graph", () => {
	const SRC = path.resolve(__dirname, "../../../../..");
	// Runtime imports only: `import type` is erased and loads nothing.
	const SPECIFIER =
		/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^'";]*?from\s+["']([^"']+)["']|(?:^|\n)\s*import\s+["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;
	const ZOD = /^zod(?:\/|$)/;

	function resolveSource(specifier: string, from: string): string | null {
		const base = specifier.startsWith("@/")
			? path.join(SRC, specifier.slice(2))
			: specifier.startsWith(".")
				? path.resolve(path.dirname(from), specifier)
				: null;
		if (base === null) return null;
		const stem = base.replace(/\.js$/, "");
		const candidates = [`${stem}.ts`, path.join(stem, "index.ts")];
		return candidates.find((candidate) => requireExists(candidate)) ?? null;
	}

	function requireExists(file: string): boolean {
		try {
			readFileSync(file);
			return true;
		} catch {
			return false;
		}
	}

	function walk(entry: string): { files: string[]; zodImports: string[] } {
		const seen = new Set<string>();
		const zodImports: string[] = [];
		const queue = [entry];
		while (queue.length > 0) {
			const file = queue.pop() as string;
			if (seen.has(file)) continue;
			seen.add(file);
			const source = readFileSync(file, "utf-8");
			for (const match of source.matchAll(SPECIFIER)) {
				const specifier = match[1] ?? match[2] ?? match[3];
				if (ZOD.test(specifier)) zodImports.push(`${path.relative(SRC, file)} -> ${specifier}`);
				const next = resolveSource(specifier, file);
				if (next !== null) queue.push(next);
			}
		}
		return { files: [...seen].map((file) => path.relative(SRC, file).replace(/\\/g, "/")), zodImports };
	}

	it.each([
		["statusLine", "service/session/records/shared/statusLine/index.ts"],
		["clockSeq", "service/session/records/shared/statusLine/clockSeq/index.ts"],
	])("%s imports no zod, directly or through anything it imports", (_name, entry) => {
		const { files, zodImports } = walk(path.join(SRC, entry));

		// A walk that found nothing would pass vacuously.
		expect(files).toContain(entry);
		expect(zodImports).toEqual([]);
	});

	it("the statusLine walk reaches the contract helpers it is allowed", () => {
		const { files } = walk(path.join(SRC, "service/session/records/shared/statusLine/index.ts"));

		expect(files).toEqual(
			expect.arrayContaining([
				"service/session/records/shared/statusLine/clockSeq/index.ts",
				"service/session/records/shared/isClosedRecord/index.ts",
				"service/session/records/shared/isIsoDateTime/index.ts",
				"util/runtimePaths/shared/isSessionId/index.ts",
			]),
		);
		expect(files).not.toContain("service/session/records/shared/schema/index.ts");
	});
});
