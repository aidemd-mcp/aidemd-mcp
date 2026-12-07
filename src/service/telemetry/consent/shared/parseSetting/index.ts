import { z } from "zod";
import isDate from "@/util/utcDate/isDate/index.js";
import unreadableSetting from "@/service/telemetry/consent/shared/unreadableSetting/index.js";
import type { TelemetrySetting } from "@/service/telemetry/types/index.js";

const dateField = z.string().refine(isDate, { message: "not a calendar date" });

/** Checked against `TelemetrySetting` so the schema and the type cannot drift. */
const settingSchema: z.ZodType<TelemetrySetting> = z.object({
	version: z.literal(1),
	// zod 3's default date-time, seconds optional, which zod 4's default no longer accepts; the hook's `isIsoDateTime` checks the same rule.
	noticeShownAt: z
		.union([z.iso.datetime(), z.iso.datetime({ precision: -1 })], { error: "Invalid ISO datetime" })
		.nullable(),
	enabled: z.boolean(),
	enabledSince: dateField.nullable(),
	disabledBy: z.enum(["user", "do-not-track", "aidemd-disabled", "unreadable"]).nullable(),
	installId: z.string().nullable(),
	lastHandledDay: dateField.nullable(),
});

const DEFAULT_SETTING: TelemetrySetting = {
	version: 1,
	noticeShownAt: null,
	enabled: false,
	enabledSince: null,
	disabledBy: null,
	installId: null,
	lastHandledDay: null,
};

const installIdSchema = z.uuidv4();

/**
 * Turns the setting file's text into a `TelemetrySetting`. `null` means the
 * file is missing and reads as never asked: the defaults (notice not shown,
 * off, no id). Text that is not JSON, fails the schema check or carries any
 * other `version` reads as the unreadable setting. An install id that is
 * not a version-4 UUID reads as no id and the notice not shown, with every
 * other field kept: the contract and the listener check `installId` as
 * version 4, so any other id would produce pings the check refuses every day,
 * and only the id and the notice are reset so a persisted off stays off and the
 * next notice draws a fresh version-4 id. Returns a fresh object each call, so
 * callers may change it freely.
 */
export default function parseSetting(text: string | null): TelemetrySetting {
	if (text === null) return { ...DEFAULT_SETTING };

	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return unreadableSetting();
	}

	const parsed = settingSchema.safeParse(json);
	if (!parsed.success) return unreadableSetting();

	const setting = parsed.data;
	if (setting.installId === null || installIdSchema.safeParse(setting.installId).success) return setting;

	return { ...setting, installId: null, noticeShownAt: null };
}
