import pageAssets from "../../shared/pageAssets/index.js";
import sendBody from "../../shared/sendBody/index.js";
import sendJson from "../../shared/sendJson/index.js";
import type { RouteInput } from "../../types/index.js";

/**
 * GET /assets/:name — the page's bundled script or stylesheet, served from the files the observer
 * loaded once at start (`ctx.pageFiles`); no file is read per request. The name is checked against
 * the two-entry allowlist first; a bundle that was not built answers 503 naming the build command;
 * an unreadable file is thrown to the dispatcher's 500.
 */
export default async function getAsset({ res, params, ctx }: RouteInput): Promise<void> {
	const name = params.name;
	const contentType = Object.hasOwn(pageAssets.contentTypes, name) ? pageAssets.contentTypes[name] : undefined;
	if (!contentType) {
		sendJson({ res, status: 404, body: { error: { message: "No such asset." } } });
		return;
	}

	const file = ctx.pageFiles[name];
	if (file === undefined || file.kind === "missing") {
		sendJson({ res, status: 503, body: { error: { message: "The observer page has not been built; run npm run build." } } });
		return;
	}
	if (file.kind === "unreadable") throw new Error(file.reason);

	sendBody({ res, status: 200, contentType, body: file.body });
}
