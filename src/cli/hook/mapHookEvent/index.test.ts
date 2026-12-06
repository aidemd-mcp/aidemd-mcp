import { describe, expect, it } from "vitest";
import type { HookInput } from "../types/index.js";
import mapHookEvent from "./index.js";

const make = (hook_event_name: string, extra: Partial<HookInput> = {}): HookInput => ({ session_id: "s1", hook_event_name, ...extra });

describe("mapHookEvent", () => {
	it.each([
		["startup", "open"],
		["resume", "open"],
		["clear", "clear"],
		["compact", "compacted"],
		["something-new", "open"],
		[undefined, "open"],
	])("SessionStart with source %s maps to working and the %s step", (source, statusStep) => {
		expect(mapHookEvent(make("SessionStart", { source }))).toEqual({ hookEvent: "SessionStart", state: "working", statusStep });
	});

	it("UserPromptSubmit maps to working and the reopen-prompt step", () => {
		expect(mapHookEvent(make("UserPromptSubmit"))).toEqual({ hookEvent: "UserPromptSubmit", state: "working", statusStep: "reopen-prompt" });
	});

	it("PostToolUse maps to working and the reopen-tool step", () => {
		expect(mapHookEvent(make("PostToolUse"))).toEqual({ hookEvent: "PostToolUse", state: "working", statusStep: "reopen-tool" });
	});

	it("Stop maps to waiting and no step, never ended", () => {
		expect(mapHookEvent(make("Stop"))).toEqual({ hookEvent: "Stop", state: "waiting", statusStep: "none" });
	});

	it.each([undefined, "logout", "prompt_input_exit", "other"])("SessionEnd with reason %s maps to ended and the close step", (reason) => {
		expect(mapHookEvent(make("SessionEnd", { reason }))).toEqual({ hookEvent: "SessionEnd", state: "ended", statusStep: "close" });
	});

	it.each(["clear", "resume"])("SessionEnd with reason %s still records ended presence but writes no status line", (reason) => {
		expect(mapHookEvent(make("SessionEnd", { reason }))).toEqual({ hookEvent: "SessionEnd", state: "ended", statusStep: "none" });
	});

	it.each(["PreToolUse", "Notification", "SubagentStop", "PreCompact", ""])("%s maps to null", (name) => {
		expect(mapHookEvent(make(name))).toBeNull();
	});
});
