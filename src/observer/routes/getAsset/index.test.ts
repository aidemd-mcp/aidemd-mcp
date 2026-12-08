import type { ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import type { ObserverContext, PageFiles, RouteInput } from "../../types/index.js";
import getAsset from "./index.js";

const LOADED: PageFiles = {
	"page.js": { kind: "loaded", body: Buffer.from("console.log(1)") },
	"page.css": { kind: "loaded", body: Buffer.from("body{}") },
};

function makeInput({ name, pageFiles = LOADED }: { name: string; pageFiles?: PageFiles }) {
	const sent: { status: number; headers: Record<string, string>; body: string } = { status: 0, headers: {}, body: "" };
	const res = {
		writeHead: (status: number, headers: Record<string, string>) => {
			sent.status = status;
			sent.headers = headers;
		},
		end: (body: string | Buffer) => {
			sent.body = body.toString();
		},
	} as unknown as ServerResponse;
	const ctx = { pageFiles } as unknown as ObserverContext;
	const input = { req: {} as RouteInput["req"], res, url: new URL("http://127.0.0.1/"), params: { name }, ctx } satisfies RouteInput;
	return { input, sent };
}

describe("getAsset", () => {
	it.each([
		{ name: "page.js", contentType: "text/javascript; charset=utf-8", body: "console.log(1)" },
		{ name: "page.css", contentType: "text/css; charset=utf-8", body: "body{}" },
	])("serves $name with its content type and nosniff", async ({ name, contentType, body }) => {
		const { input, sent } = makeInput({ name });

		await getAsset(input);

		expect(sent.status).toBe(200);
		expect(sent.headers["Content-Type"]).toBe(contentType);
		expect(sent.headers["X-Content-Type-Options"]).toBe("nosniff");
		expect(sent.body).toBe(body);
	});

	it.each(["index.html", "../package.json", "..%2Fpackage.json", "page.js.map", "toString", "__proto__", ""])("answers 404 for %s", async (name) => {
		const { input, sent } = makeInput({ name });

		await getAsset(input);

		expect(sent.status).toBe(404);
		expect(JSON.parse(sent.body)).toEqual({ error: { message: "No such asset." } });
	});

	it("answers 503 naming the build command when the file was missing at start", async () => {
		const { input, sent } = makeInput({ name: "page.js", pageFiles: { "page.js": { kind: "missing" }, "page.css": { kind: "missing" } } });

		await getAsset(input);

		expect(sent.status).toBe(503);
		expect(JSON.parse(sent.body).error.message).toBe("The observer page has not been built; run npm run build.");
	});

	it("throws the reason of a file that could not be read at start", async () => {
		const { input } = makeInput({ name: "page.css", pageFiles: { ...LOADED, "page.css": { kind: "unreadable", reason: "EISDIR: illegal operation" } } });

		await expect(getAsset(input)).rejects.toThrow("EISDIR: illegal operation");
	});
});
