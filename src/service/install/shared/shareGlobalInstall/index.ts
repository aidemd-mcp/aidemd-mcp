import type { GlobalInstall, ReadGlobalInstall } from "@/types/index.js";
import resolveGlobalInstall from "../resolveGlobalInstall/index.js";

/**
 * Creates the reader every category of one tool or command call shares, so the
 * call settles the aide package's global install at most once. The first use
 * calls `resolveGlobalInstall()`; every later use returns that same promise, and a
 * call that never reads it never asks npm. All state lives in the returned
 * closure, nothing at module level, so the answer never outlives the call that
 * created the reader: every tool or command call creates exactly one at its top
 * and passes it to every category.
 */
export default function shareGlobalInstall(): ReadGlobalInstall {
	let answer: Promise<GlobalInstall> | undefined;
	return () => (answer ??= resolveGlobalInstall());
}
