import ServiceError, { type ErrorCode, type ServiceResult } from "@/error/index.js";
import state from "@/state/index.js";
import type { AllowedFolder } from "@/types/readAccess/index.js";
import folderContaining from "../shared/folderContaining/index.js";
import realTarget from "./realTarget/index.js";

/**
 * Says whether an absolute path lies in a folder the server allowed for reading: the
 * allowed folder itself, or anything below it, judged on real paths so a link can neither
 * carry a path out of an allowed folder nor bring one in. A path that does not exist is
 * judged on the real place it would have, the real path of its deepest existing ancestor
 * followed by the missing part, so a missing path inside an allowed folder is allowed and any
 * other is not; a path with no real place (a dangling link on the way, no existing ancestor)
 * is not allowed. The answer never says whether the path exists: callers learn that from
 * reading it. It takes no project root: callers settle "inside the project" first and ask
 * only about outside paths. Only reads the state.
 *
 * Returns these error codes:
 * - `UNEXPECTED`: anything else; it never throws.
 */
export default async function find({ path }: { path: string }): Promise<ServiceResult<{ allowed: true; folder: string; entry: AllowedFolder } | { allowed: false }, ErrorCode<"readAccess">>> {
	try {
		const target = await realTarget({ path });
		if (target === null) return { data: { allowed: false } };

		const allowed = state.get("readAccess.allowed");
		const folder = folderContaining({ allowed, path: target });
		if (folder === null) return { data: { allowed: false } };

		return { data: { allowed: true, folder, entry: allowed[folder] } };
	} catch (err) {
		return { error: ServiceError.from(err) };
	}
}
