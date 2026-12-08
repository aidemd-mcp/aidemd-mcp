import protocol from "@/service/session/records/shared/protocol/index.js";

/**
 * The ports a start tries, in order (brief commitment #98): the preferred ports first, in the order
 * given (a start passes the last recorded port, then the user's port or the list head), then
 * `protocol.ports` in their listed order, each port once.
 */
export default function listPorts({ preferred }: { preferred: number[] }): number[] {
	return [...new Set([...preferred, ...protocol.ports])];
}
