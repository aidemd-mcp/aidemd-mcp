import { z } from "zod";

/**
 * The body of `POST /api/shutdown`: the caller's AIDE package version. Strict, so an unknown key is
 * rejected like it is on an event post.
 */
export const schema = z.object({ version: z.string().min(1) }).strict();

export type ShutdownRequest = z.infer<typeof schema>;

/**
 * The header that marks a shutdown request as the `observer stop` command's, and the value it
 * carries. The observer accepts it from a caller of any version. It rides in a header because the
 * body schema is strict in every released observer, so a body field would make an older observer
 * answer 400; an older observer ignores the header and stops for a strictly newer caller, which
 * every CLI that has the stop command is.
 */
export const stopHeader = "x-aide-observer-stop";
export const stopValue = "1";
