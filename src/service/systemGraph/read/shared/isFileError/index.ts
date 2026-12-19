/**
 * Answers whether a thrown value is a Node filesystem failure: an `Error` whose `code` is a string
 * (`ENOENT`, `EACCES`, `EISDIR`, ...). It catches nothing and reads no file; the orchestrators that
 * read a file use it to recognise the library failure they carry on from.
 */
export default function isFileError(err: unknown): err is NodeJS.ErrnoException & { code: string } {
	return err instanceof Error && typeof (err as NodeJS.ErrnoException).code === "string";
}
