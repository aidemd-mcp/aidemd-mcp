import * as z from "zod";

/**
 * Scheme http or https in any case, `://`, an authority of RFC 3986 characters (host, optional
 * userinfo and port), then optionally a path, query or fragment with no whitespace. Case is written
 * as character classes because a regex flag does not emit into the published schema.
 */
const LINK_PATTERN = /^[Hh][Tt][Tt][Pp][Ss]?:\/\/[A-Za-z0-9._~%!$&'()*+,;=:@\[\]-]+(?:[\/?#]\S*)?$/;

/**
 * A link to documentation or to a schema: an http or https URL. The regex is the whole rule, so
 * the published schema's `pattern` and the tools accept exactly the same strings; it no longer
 * trims.
 */
const link = z.string().regex(LINK_PATTERN, { message: "must be an http or https URL" });

export default link;
