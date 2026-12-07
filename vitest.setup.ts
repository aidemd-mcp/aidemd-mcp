import { listenerOrigin } from "@aidemd-mcp/telemetry-contract";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Test safety net: every test process gets its own throwaway per-user AIDE root.
 *
 * AIDEMD_HOME overrides the per-user root on every OS, and while it is set the one-time move from
 * the old Windows location never runs. A test that does not stub it therefore can never read,
 * write or move the user's real `%USERPROFILE%\.aidemd` (or old `%LOCALAPPDATA%\aidemd`).
 * Tests that need their own root still stub AIDEMD_HOME themselves.
 */
if (!process.env.AIDEMD_HOME) {
	process.env.AIDEMD_HOME = join(mkdtempSync(join(tmpdir(), "aide-test-home-")), "aidemd");
}

/**
 * Test safety net: no test process can post to the live telemetry listener.
 *
 * The listener address comes from the telemetry contract, and a test that reached the default
 * `postPing` without an injected fetch would send a real ping and pollute the listener's data.
 * This wraps `globalThis.fetch` once: a request to the listener's origin (a string, a URL or a
 * Request) rejects, and every other request goes to the original fetch unchanged. Tests that stub
 * `fetch` themselves (`vi.stubGlobal`, an injected `fetch` parameter) replace or bypass this wrapper.
 */
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
	const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
	if (url.startsWith(listenerOrigin)) {
		return Promise.reject(new Error(`Tests must never reach the telemetry listener (${listenerOrigin}); inject a fetch instead.`));
	}
	return realFetch(input, init);
};
