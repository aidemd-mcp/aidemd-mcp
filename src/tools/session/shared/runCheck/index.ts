import check from "@/service/session/check/index.js";
import callerOf from "@/tools/session/shared/callerOf/index.js";
import describeHolders from "@/tools/session/shared/describeHolders/index.js";
import type { CheckVerdict } from "@/service/session/types/index.js";
import type { DescribedHolder } from "@/tools/session/shared/types/index.js";

/**
 * Runs the one-open-session check for the calling conversation and, on a halt, describes each holder
 * with its pipeline and phase. `holders` is empty for a clean or error verdict.
 */
export default async function runCheck({
	projectRoot,
}: {
	projectRoot: string;
}): Promise<{ verdict: CheckVerdict; holders: DescribedHolder[] }> {
	const caller = await callerOf();
	const verdict = await check({ projectRoot, caller });
	if (verdict.verdict !== "halt") return { verdict, holders: [] };

	const holders = await describeHolders({ projectRoot, holders: verdict.holders });
	return { verdict, holders };
}
