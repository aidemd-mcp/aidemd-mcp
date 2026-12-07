import { readFile } from "node:fs/promises";
import resolveTelemetry from "@/util/runtimePaths/resolveTelemetry/index.js";
import retryLocked from "@/util/retryLocked/index.js";
import parseSetting from "@/service/telemetry/consent/shared/parseSetting/index.js";
import unreadableSetting from "@/service/telemetry/consent/shared/unreadableSetting/index.js";
import type { TelemetrySetting } from "@/service/telemetry/types/index.js";

/**
 * Reads the per-user telemetry setting. A missing file reads as never asked
 * (the defaults, notice not shown). A file that exists but cannot be read,
 * parsed or checked reads as off, decided by the unreadable setting, so a
 * broken file never turns telemetry on. The read goes through `retryLocked`
 * so a reader that races another process's rename on Windows is not mistaken
 * for a broken file. Never writes or creates anything.
 */
export default async function readSetting(): Promise<TelemetrySetting> {
	const { settingFile } = resolveTelemetry();

	let text: string;
	try {
		text = await retryLocked({ run: () => readFile(settingFile, "utf8") });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return parseSetting(null);
		return unreadableSetting();
	}

	return parseSetting(text);
}
