import resolvePort from "@/observer/resolvePort/index.js";
import protocol from "@/service/session/records/shared/protocol/index.js";

/**
 * The ports `observer scan` probes, in order, and a note when the environment setting was unusable.
 * With `AIDE_OBSERVER_PORT` set to a valid port, that port comes first and the list follows (each
 * port once); otherwise it is the list alone. An unusable value scans the list only and says so in
 * `note`; a valid or absent value has no note. Reads the environment through `resolvePort`, the one
 * place that rule lives. Pure apart from that read; never throws.
 */
export default function listScanPorts(): { ports: number[]; note: string | null } {
	const choice = resolvePort({});
	if (!choice.ok) {
		return {
			ports: [...protocol.ports],
			note: `${protocol.portEnvVar} is set to an unusable value (${choice.reason}); scanned the list only.`,
		};
	}
	if (choice.source === "env") return { ports: [...new Set([choice.port, ...protocol.ports])], note: null };
	return { ports: [...protocol.ports], note: null };
}
