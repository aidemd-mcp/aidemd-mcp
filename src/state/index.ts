import createState from "@aidemd-mcp/state";
import type { ReadAccessState } from "@/types/readAccess/index.js";

/**
 * The app's one state instance: what the server knows right now about what it tracks.
 * One top-level key per service domain, written only by that domain's services
 * (`readAccess`: only `src/service/readAccess` writes it), read or subscribed by anyone.
 * Held in memory for the life of the process and rebuilt at each start; never holds a secret.
 */
export default createState<{ readAccess: ReadAccessState }>({
	// keyed by folder path; a folder path is never put into a dot path (it may contain dots), so the whole record is read and replaced
	readAccess: { allowed: {} },
});
