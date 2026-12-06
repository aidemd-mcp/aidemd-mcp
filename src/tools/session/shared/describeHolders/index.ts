import readLog from "@/service/session/records/readLog/index.js";
import findCurrentPipeline from "@/service/observer/status/shared/findCurrentPipeline/index.js";
import findOpenPhase from "@/service/observer/status/shared/findOpenPhase/index.js";
import resolve from "@/util/runtimePaths/resolve/index.js";
import type { Holder } from "@/service/session/types/index.js";
import type { DescribedHolder } from "@/tools/session/shared/types/index.js";

/**
 * Adds each holder's current pipeline and open phase, read from its log by the same rules the status
 * page uses. A holder with no log, or a log that cannot be read, gets nulls. Never throws.
 */
export default async function describeHolders({
	projectRoot,
	holders,
}: {
	projectRoot: string;
	holders: Holder[];
}): Promise<DescribedHolder[]> {
	return Promise.all(holders.map((holder) => describeOne({ projectRoot, holder })));
}

/** One holder with its pipeline and phase, or with nulls when its log is missing or unreadable. */
async function describeOne({ projectRoot, holder }: { projectRoot: string; holder: Holder }): Promise<DescribedHolder> {
	const none: DescribedHolder = { ...holder, pipeline: null, phase: null };
	if (holder.logId === null) return none;

	try {
		const { projectKey } = resolve({ projectRoot });
		const log = await readLog({ projectKey, logId: holder.logId });
		if (log === null || log.unreadable) return none;

		const pipeline = findCurrentPipeline({ events: log.events })?.pipeline ?? null;
		const phase = findOpenPhase({ projectRoot, events: log.events, pipeline })?.phase ?? null;
		return { ...holder, pipeline, phase };
	} catch {
		return none;
	}
}
