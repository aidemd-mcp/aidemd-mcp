import findBlockingSwitch from "@/service/telemetry/consent/shared/findBlockingSwitch/index.js";
import noticeFlag from "@/service/telemetry/consent/shared/noticeFlag/index.js";
import readSetting from "@/service/telemetry/consent/readSetting/index.js";
import format from "@/util/utcDate/format/index.js";
import type { Decision } from "@/service/telemetry/types/index.js";

/**
 * Answers "may this process send now, and which row decided it", the one
 * precedence every caller shares (brief commitment 3, first match wins):
 * the two env switches, CI, a non-interactive caller, a setting file that could
 * not be read (off, until a human turns telemetry on), no notice recorded, the
 * notice seen today (off until that UTC day is over, whichever process
 * recorded it: read from the persisted `noticeShownAt`, or from this
 * process's notice flag for a turn-on it recorded), the setting off, else on.
 * Rows 1-4 answer from the `env` passed in whatever the file says.
 * Reads the setting; writes nothing.
 */
export default async function decide({
	interactive,
	now = new Date(),
	env = process.env,
}: {
	interactive: boolean;
	now?: Date;
	env?: NodeJS.ProcessEnv;
}): Promise<Decision> {
	const blocking = findBlockingSwitch({ interactive, env });
	if (blocking !== null) return { allowed: false, decidedBy: blocking };

	const setting = await readSetting();
	if (setting.disabledBy === "unreadable") return { allowed: false, decidedBy: "setting-unreadable" };
	if (setting.noticeShownAt === null) return { allowed: false, decidedBy: "notice-not-shown" };

	const today = format({ at: now });
	if (format({ at: new Date(setting.noticeShownAt) }) >= today) return { allowed: false, decidedBy: "notice-this-run" };

	const recordedOn = noticeFlag.recordedOn();
	if (recordedOn !== null && today <= recordedOn) return { allowed: false, decidedBy: "notice-this-run" };

	if (!setting.enabled) return { allowed: false, decidedBy: "setting-off" };
	return { allowed: true, decidedBy: "setting-on" };
}
