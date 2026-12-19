import * as z from "zod";

/** A string holding at least one non-whitespace character; checked, never trimmed, so output equals input. */
const text = z.string().regex(/\S/, { message: "must not be empty" });

export default text;
