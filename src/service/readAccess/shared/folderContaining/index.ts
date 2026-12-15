import type { AllowedFolder } from "@/types/readAccess/index.js";
import isInside from "../isInside/index.js";

/**
 * Finds the allowed folder that holds `path`: the key of `allowed` that `path`
 * equals or lies below, or `null` when no allowed folder holds it. Allowed
 * folders never nest, so at most one key matches; the first is returned.
 */
export default function folderContaining({
	allowed,
	path,
}: {
	allowed: Readonly<Record<string, AllowedFolder>>;
	path: string;
}): string | null {
	return Object.keys(allowed).find((folder) => isInside({ folder, path })) ?? null;
}
