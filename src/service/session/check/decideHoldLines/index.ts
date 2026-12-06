import type { HoldKind, SessionRef } from "@/service/session/types/index.js";
import type { HoldRead } from "@/service/session/records/types/index.js";
import sameRefs from "@/service/session/check/sameRefs/index.js";

/**
 * Decides which hold lines the caller's log gains for this check, in write order.
 *
 * With holders (a halt): no open hold gives `halted(holders)`; an open hold on the same refs gives
 * nothing; an open hold on different refs gives `halt_cleared(old)` then `halted(new)`.
 * Without holders (clean): an open hold gives `halt_cleared(old)`; no open hold gives nothing.
 */
export default function decideHoldLines({
	lastHold,
	holders,
}: {
	lastHold: HoldRead;
	holders: SessionRef[];
}): { kind: HoldKind; holders: SessionRef[] }[] {
	if (holders.length === 0) {
		return lastHold.open ? [{ kind: "halt_cleared", holders: lastHold.holders }] : [];
	}
	if (!lastHold.open) {
		return [{ kind: "halted", holders }];
	}
	if (sameRefs({ a: lastHold.holders, b: holders })) {
		return [];
	}
	return [
		{ kind: "halt_cleared", holders: lastHold.holders },
		{ kind: "halted", holders },
	];
}
