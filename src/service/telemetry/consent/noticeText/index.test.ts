import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "@aidemd-mcp/telemetry-contract";
import { describe, expect, it } from "vitest";
import noticeText from "./index.js";

/** Five folders up from `noticeText/`: consent, telemetry, service, src, the project root. */
const readme = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../README.md"),
  "utf8",
);

/** Each field of the contract, in the plain words the notice uses for it. */
const FIELD_FRAGMENTS = {
  schema: "format version",
  installId: "random install id",
  day: "UTC day",
  aidemdVersion: "AIDEMD version",
  launch: "how AIDEMD was launched",
  os: "operating system",
  node: "Node version",
  sessions: "AIDE sessions",
  phases: "pipeline phases",
  qa: "QA results",
  toolCalls: "AIDE tool calls",
  agents: "Claude Code, Cursor or other",
  sessionLength: "session lengths",
  phasesPerSession: "phases per session",
  phaseDurations: "how long phases took",
  projects: "number of projects",
  sessionsPerProject: "sessions per project",
} as const;

const OTHER_FRAGMENTS = [
  "can't be traced back to you",
  "country",
  "never stores or logs",
  "paths",
  "prompts",
  "error text",
  "hostnames",
  "client name",
  "DO_NOT_TRACK=1",
  "AIDEMD_TELEMETRY_DISABLED=1",
  "`aidemd-mcp telemetry off`",
  "`aidemd-mcp telemetry status`",
  "Nothing has been sent yet.",
];

const fields = Object.keys(v2.shape);

describe("noticeText", () => {
  it("has a notice fragment for exactly the contract's fields, so a field the contract adds fails until the notice covers it", () => {
    expect(new Set(Object.keys(FIELD_FRAGMENTS))).toEqual(new Set(fields));
  });

  it.each(Object.entries(FIELD_FRAGMENTS))("names the field %s as %j", (_field, fragment) => {
    expect(noticeText).toContain(fragment);
  });

  it.each(OTHER_FRAGMENTS)("contains %s", (fragment) => {
    expect(noticeText).toContain(fragment);
  });

  it("is a single line with no trailing whitespace", () => {
    expect(noticeText).not.toMatch(/\n/);
    expect(noticeText).toBe(noticeText.trim());
  });
});

describe("README telemetry section", () => {
  it("quotes the notice word for word", () => {
    expect(readme).toContain(noticeText);
  });

  it.each(fields)("names the contract field %s in backticks", (field) => {
    expect(readme).toContain(`\`${field}\``);
  });

  it("names the country the listener derives", () => {
    expect(readme).toContain("country");
  });
});
