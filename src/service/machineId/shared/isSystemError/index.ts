/**
 * Says whether an error is a Node system error (ENOENT, EACCES, EISDIR, ENOTDIR
 * and the like): an `Error` whose `code` is a string. The orchestrators use it
 * to tell a filesystem failure, which gets one of the service's codes, from a
 * bug, which becomes `UNEXPECTED`.
 */
export default function isSystemError(error: unknown): error is NodeJS.ErrnoException {
	return error instanceof Error && typeof (error as NodeJS.ErrnoException).code === "string";
}
