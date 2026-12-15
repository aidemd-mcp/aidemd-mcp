import type { AllowedFolder } from "@/types/readAccess/index.js";
import isInside from "../../shared/isInside/index.js";

/** Lists the keys of `allowed` that lie below `folder`, never `folder` itself: the entries an allow of `folder` would absorb. */
export default function foldersInside({
	allowed,
	folder,
}: {
	allowed: Readonly<Record<string, AllowedFolder>>;
	folder: string;
}): string[] {
	return Object.keys(allowed).filter((key) => key !== folder && isInside({ folder, path: key }));
}
