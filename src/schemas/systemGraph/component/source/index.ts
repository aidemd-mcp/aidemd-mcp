import * as z from "zod";

/**
 * Two branches. A URL: scheme http, https, ssh, git+ssh or git (any case), `://`, an authority of
 * RFC 3986 characters, then a path with at least one non-empty segment before any `?` or `#`.
 * Or the scp-like `user@host:path`, whose path does not start with `/`. Case is written as
 * character classes because a regex flag does not emit into the published schema.
 */
const SOURCE_PATTERN =
	/^(?:(?:[Hh][Tt][Tt][Pp][Ss]?|[Ss][Ss][Hh]|[Gg][Ii][Tt](?:\+[Ss][Ss][Hh])?):\/\/[A-Za-z0-9._~%!$&'()*+,;=:@\[\]-]+\/+[^\s\/?#]\S*|[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[^\s\/]\S*)$/;

/**
 * The repository a component lives in: a remote URL such as https://host/owner/repo or
 * git@host:owner/repo. A local folder or a package name is refused. The regex is the whole rule
 * (two branches, described on the pattern), so the published schema's `pattern` and the tools
 * accept exactly the same strings.
 */
const source = z.string().regex(SOURCE_PATTERN, {
	message: "must be a repository URL such as https://host/owner/repo or git@host:owner/repo, not a local folder or a package name",
});

export default source;
