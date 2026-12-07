import type { TelemetrySetting } from "@/service/telemetry/types/index.js";

/**
 * What a setting file that exists but cannot be read reads as: off, decided by
 * the unreadable setting, with nothing from the broken file trusted (no id, no
 * notice, no days). Only a human's `turnOn` clears it, because `applyNotice`
 * keeps any persisted off. Returns a fresh object each call, so callers may
 * change it freely.
 */
export default function unreadableSetting(): TelemetrySetting {
	return {
		version: 1,
		noticeShownAt: null,
		enabled: false,
		enabledSince: null,
		disabledBy: "unreadable",
		installId: null,
		lastHandledDay: null,
	};
}
