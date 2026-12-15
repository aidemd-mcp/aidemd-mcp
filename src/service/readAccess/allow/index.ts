import ServiceError, { type ErrorCode, type ServiceResult } from "@/error/index.js";
import record from "@/service/session/records/record/allow/index.js";
import state from "@/state/index.js";
import folderContaining from "../shared/folderContaining/index.js";
import buildEntry from "./buildEntry/index.js";
import foldersInside from "./foldersInside/index.js";
import locateFolder from "./locateFolder/index.js";
import takeTurn from "./takeTurn/index.js";

/**
 * Allows one folder outside the project for reading: records the allow in the session log, then
 * keeps the folder in the app state with its label, reason and details. The folder is kept under
 * its real path. Allows run one at a time. A folder inside an allowed one answers `already-allowed`
 * naming that parent and changes nothing; a folder holding allowed ones replaces them with itself
 * and lists them as `absorbed`; the same folder again replaces its entry (`replaced`). Nothing is
 * kept unless the session log wrote the record. `reason` is a plain string on purpose: judging it
 * is this service's rule.
 *
 * Returns these error codes, checked in this order:
 * - `UNKNOWN_REASON`: `reason` is not a known reason.
 * - `MISSING_DETAILS`: a `user-request` allow carries no details, or only whitespace.
 * - `NOT_A_FOLDER`: the path is not an existing folder.
 * - `INSIDE_PROJECT`: the folder is the project root or lies inside it.
 * - `CONTAINS_PROJECT`: the folder holds the project (its parent, any ancestor, the filesystem root).
 * - `NOT_RECORDED`: the session log did not write the record; nothing was kept.
 * - `UNEXPECTED`: anything else; it never throws.
 */
export default async function allow({
	projectRoot,
	path,
	label,
	reason,
	details,
}: {
	projectRoot: string;
	path: string;
	label: string;
	reason: string;
	details?: string;
}): Promise<
	ServiceResult<
		| { outcome: "allowed"; folder: string; replaced: boolean; absorbed: string[] }
		| { outcome: "already-allowed"; folder: string; parent: string },
		ErrorCode<"readAccess">
	>
> {
	return takeTurn(async () => {
		try {
			const context = { projectRoot, path, label, reason };

			const built = buildEntry({ label, reason, details });
			if (built.kind === "unknown-reason") {
				return { error: new ServiceError(ServiceError.error.readAccess.UNKNOWN_REASON, { context }) };
			}
			if (built.kind === "missing-details") {
				return { error: new ServiceError(ServiceError.error.readAccess.MISSING_DETAILS, { context }) };
			}
			const { entry } = built;

			const located = await locateFolder({ projectRoot, path });
			if (located.kind === "not-a-folder") {
				return { error: new ServiceError(ServiceError.error.readAccess.NOT_A_FOLDER, { context }) };
			}
			if (located.kind === "inside-project") {
				return { error: new ServiceError(ServiceError.error.readAccess.INSIDE_PROJECT, { context }) };
			}
			if (located.kind === "contains-project") {
				return { error: new ServiceError(ServiceError.error.readAccess.CONTAINS_PROJECT, { context }) };
			}
			const { folder } = located;

			const holder = folderContaining({ allowed: state.get("readAccess.allowed"), path: folder });
			if (holder !== null && holder !== folder) {
				return { data: { outcome: "already-allowed" as const, folder, parent: holder } };
			}

			const { logged } = await record({
				projectRoot,
				folder,
				label: entry.label,
				reason: entry.reason,
				...(entry.details === undefined ? {} : { details: entry.details }),
			});
			if (logged !== "written") {
				return { error: new ServiceError(ServiceError.error.readAccess.NOT_RECORDED, { context: { ...context, logged } }) };
			}

			let replaced = false;
			let absorbed: string[] = [];
			state.update("readAccess.allowed", (current) => {
				replaced = Object.hasOwn(current, folder);
				absorbed = foldersInside({ allowed: current, folder });
				const kept = Object.fromEntries(Object.entries(current).filter(([key]) => !absorbed.includes(key)));
				return { ...kept, [folder]: entry };
			});

			return { data: { outcome: "allowed" as const, folder, replaced, absorbed } };
		} catch (err) {
			return { error: ServiceError.from(err) };
		}
	});
}
