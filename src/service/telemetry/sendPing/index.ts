import { v2 } from "@aidemd-mcp/telemetry-contract";
import check from "@aidemd-mcp/telemetry-contract/check";
import claimDay from "@/service/telemetry/consent/claimDay/index.js";
import decide from "@/service/telemetry/consent/decide/index.js";
import readSetting from "@/service/telemetry/consent/readSetting/index.js";
import isEmptyDay from "@/service/telemetry/sendPing/isEmptyDay/index.js";
import listDueDays from "@/service/telemetry/sendPing/listDueDays/index.js";
import postPing from "@/service/telemetry/sendPing/postPing/index.js";
import type { ComposePing, DecidedBy, SendReport } from "@/service/telemetry/types/index.js";
import readPackageVersion from "@/util/readPackageVersion/index.js";

/** The switches that make a day permanently unsent: claimed so a later run never back-fills it (brief commitment 10a). */
const CLAIMING_STOPS: DecidedBy[] = ["do-not-track", "aidemd-disabled", "ci", "setting-off"];

/** Writes one line to stderr: the default for `sendPing`'s `log`. */
const logToStderr = (line: string): void => {
	process.stderr.write(`${line}
`);
};

/**
 * The daily send (brief commitments 10 and 23): lists the finished days still
 * due, then handles them serially, oldest first, one day at a time. Consent is
 * asked before every day, catch-up days included. Each ping passes the telemetry
 * contract's `check` before it is claimed, and the day is claimed before it is
 * posted; only a call that advanced the claim posts (a day another process
 * already claimed is skipped silently), so a claimed day never goes twice, and a
 * failed or refused day is dropped, never retried on a later run. `compose` is
 * handed in by the observer so telemetry never imports the event readers.
 *
 * Logs, through `log` (default: a line on stderr), only two things: the code of
 * a check refusal and the reason of a listener refusal. Never a message, a field
 * name, a value or the version.
 *
 * Stops early, claiming nothing, when consent says no for a reason that may
 * pass (`notice-not-shown`, `notice-this-run`, `non-interactive`), when there is
 * no install id, when `version` is not a version number the contract accepts
 * (`version-unknown`, before composing, so the days stay due), or when `compose`
 * rejects (`compose-failed`). A rejected claim stops with `claim-failed` and posts
 * nothing.
 *
 * Never rejects; the report says what happened.
 */
export default async function sendPing({
	today,
	interactive,
	compose,
	post = postPing,
	log = logToStderr,
	version = readPackageVersion(),
}: {
	today: string;
	interactive: boolean;
	compose: ComposePing;
	post?: typeof postPing;
	log?: (line: string) => void;
	version?: string;
}): Promise<SendReport> {
	const report: SendReport = { days: [], stoppedBy: null };

	// 1. The days still due after the persisted bounds.
	const initial = await readSetting();
	const dueDays = listDueDays({
		today,
		lastHandledDay: initial.lastHandledDay,
		enabledSince: initial.enabledSince,
	});

	for (const day of dueDays) {
		// 2. Re-check the bounds: a turn-on mid-loop re-stamps enabledSince, a claim moves lastHandledDay.
		const current = await readSetting();
		const stillDue = listDueDays({
			today,
			lastHandledDay: current.lastHandledDay,
			enabledSince: current.enabledSince,
		});
		if (!stillDue.includes(day)) continue;

		// 3. Ask consent for this day.
		const decision = await decide({ interactive });
		if (!decision.allowed) {
			if (!CLAIMING_STOPS.includes(decision.decidedBy)) {
				report.stoppedBy = decision.decidedBy;
				return report;
			}
			try {
				await claimDay({ day });
			} catch {
				report.stoppedBy = "claim-failed";
				return report;
			}
			report.days.push({ day, outcome: "switched-off" });
			continue;
		}

		// 4. No install id means the notice was never recorded: nothing to send as.
		if (current.installId === null) {
			report.stoppedBy = "notice-not-shown";
			return report;
		}

		// 5. An unreadable version stops the pass before composing: the days stay due for a later pass.
		if (!v2.shape.aidemdVersion.safeParse(version).success) {
			log("telemetry: pings were not sent: this AIDEMD's version is not a valid version number");
			report.stoppedBy = "version-unknown";
			return report;
		}

		// 6. Compose the day's payload; a failed compose claims nothing.
		let payload;
		try {
			payload = await compose({ day, installId: current.installId });
		} catch {
			report.stoppedBy = "compose-failed";
			return report;
		}

		// 7. An empty day is claimed and not posted.
		if (isEmptyDay(payload)) {
			try {
				await claimDay({ day });
			} catch {
				report.stoppedBy = "claim-failed";
				return report;
			}
			report.days.push({ day, outcome: "empty" });
			continue;
		}

		// 8. The contract's check before claiming: a refused ping is never posted, its day is claimed
		//    and dropped, and only the refusal's code is logged.
		const checked = check(payload);
		if (checked.error !== undefined) {
			log(`telemetry: a ping was not sent: the check refused it (${checked.error.code})`);
			try {
				await claimDay({ day });
			} catch {
				report.stoppedBy = "claim-failed";
				return report;
			}
			report.days.push({ day, outcome: "refused" });
			continue;
		}

		// 9. Claim before posting, so a takeover or crash mid-request cannot send the day twice.
		//    Post only when this call advanced the claim; a day another process claimed is skipped silently.
		let won;
		try {
			won = await claimDay({ day });
		} catch {
			report.stoppedBy = "claim-failed";
			return report;
		}
		if (!won.claimed) continue;

		// 10. Post the checked ping once (one retry inside); a failure leaves the day claimed and dropped.
		//     Only a listener refusal's reason is logged.
		const result = await post({ payload: checked.data });
		if (result.error?.code === "REJECTED" && result.error.reason !== undefined) {
			log(`telemetry: the listener refused a ping (${result.error.reason})`);
		}
		report.days.push({ day, outcome: result.error === undefined ? "sent" : "failed" });
	}

	return report;
}
