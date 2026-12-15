import * as z from "zod";
import isRepositoryUrl from "./isRepositoryUrl/index.js";

/**
 * The repository a component lives in: a remote URL such as
 * https://host/owner/repo or git@host:owner/repo. A local folder or a package
 * name is refused.
 */
const sourceSchema = z.string().refine(isRepositoryUrl, {
	message: "must be a repository URL such as https://host/owner/repo or git@host:owner/repo, not a local folder or a package name",
});

export default sourceSchema;
