const URL_PROTOCOLS = new Set(["https:", "http:", "ssh:", "git+ssh:", "git:"]);
const SCP_LIKE = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:([^\s]+)$/;

/**
 * True when `value` names a remote repository: a URL with an http, https, ssh,
 * git+ssh or git protocol, a host and at least one path segment, or the
 * scp-like form `user@host:path`. Local folders, package names and
 * shorthand such as `github:owner/repo` are false.
 */
function isRepositoryUrl(value: string): boolean {
	if (value === "" || /\s/.test(value)) {
		return false;
	}

	const scpPath = SCP_LIKE.exec(value)?.[1];
	if (scpPath !== undefined) {
		return !scpPath.startsWith("/") && scpPath.split("/").some((segment) => segment !== "");
	}

	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return false;
	}

	if (!URL_PROTOCOLS.has(url.protocol) || url.hostname === "") {
		return false;
	}

	return url.pathname.split("/").some((segment) => segment !== "");
}

export default isRepositoryUrl;
