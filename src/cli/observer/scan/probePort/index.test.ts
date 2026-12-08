import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createTcpServer, type Server as TcpServer, type Socket } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import pageAssets from "@/observer/shared/pageAssets/index.js";
import protocol from "@/service/session/records/shared/protocol/index.js";
import probePort from "./index.js";

vi.setConfig({ testTimeout: 8000 });

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let httpServers: Server[] = [];
let tcpServers: TcpServer[] = [];
let tcpSockets: Socket[] = [];

async function listenHttp(handler: Handler): Promise<number> {
	const server = createServer(handler);
	httpServers.push(server);
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", () => done()));
	return (server.address() as { port: number }).port;
}

async function listenSilent(): Promise<number> {
	const server = createTcpServer((socket) => {
		tcpSockets.push(socket);
		socket.on("error", () => {});
	});
	tcpServers.push(server);
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", () => done()));
	return (server.address() as { port: number }).port;
}

afterEach(async () => {
	for (const server of httpServers) {
		server.closeAllConnections();
		await new Promise<void>((done) => server.close(() => done()));
	}
	for (const socket of tcpSockets) socket.destroy();
	for (const server of tcpServers) await new Promise<void>((done) => server.close(() => done()));
	httpServers = [];
	tcpServers = [];
	tcpSockets = [];
});

describe("probePort", () => {
	it("is free when nothing listens", async () => {
		const port = await listenHttp((_req, res) => res.end());
		const server = httpServers.pop()!;
		await new Promise<void>((done) => server.close(() => done()));
		await expect(probePort({ port, token: null })).resolves.toEqual({ kind: "free" });
	});

	it("reads an observer's index answer, sending the token it was given", async () => {
		let seenToken: string | string[] | undefined;
		const port = await listenHttp((req, res) => {
			seenToken = req.headers[protocol.tokenHeader];
			res.setHeader("content-type", "application/json");
			res.end(JSON.stringify({ data: { observer: protocol.indexMarker, version: "0.27.0", pid: 4242 } }));
		});
		await expect(probePort({ port, token: "tok" })).resolves.toEqual({ kind: "observer", version: "0.27.0", pid: 4242 });
		expect(seenToken).toBe("tok");
	});

	it("keeps a null pid when the observer sends none", async () => {
		const port = await listenHttp((_req, res) => {
			res.end(JSON.stringify({ data: { observer: protocol.indexMarker, version: "0.20.0" } }));
		});
		await expect(probePort({ port, token: null })).resolves.toEqual({ kind: "observer", version: "0.20.0", pid: null });
	});

	it("reads a 401 followed by the observer's own page shell as an observer with no version or pid", async () => {
		const port = await listenHttp((req, res) => {
			if (String(req.headers.accept).includes("text/html")) {
				res.setHeader("content-type", "text/html");
				res.end(`<script src="${pageAssets.urlFolder}${pageAssets.script}"></script>`);
				return;
			}
			res.statusCode = 401;
			res.end("{}");
		});
		await expect(probePort({ port, token: "other-users-token" })).resolves.toEqual({ kind: "observer", version: null, pid: null });
	});

	it("is other for a 401 whose shell is not the observer's", async () => {
		const port = await listenHttp((req, res) => {
			if (String(req.headers.accept).includes("text/html")) {
				res.end("<html>something else</html>");
				return;
			}
			res.statusCode = 401;
			res.end();
		});
		await expect(probePort({ port, token: null })).resolves.toEqual({ kind: "other" });
	});

	it("is other for a plain HTTP server", async () => {
		const port = await listenHttp((_req, res) => res.end("hello"));
		await expect(probePort({ port, token: null })).resolves.toEqual({ kind: "other" });
	});

	it("is other for a 200 JSON answer that is not the observer's", async () => {
		const port = await listenHttp((_req, res) => res.end(JSON.stringify({ data: { observer: "something-else" } })));
		await expect(probePort({ port, token: null })).resolves.toEqual({ kind: "other" });
	});

	it("is other for a server that never answers", async () => {
		const port = await listenSilent();
		await expect(probePort({ port, token: null })).resolves.toEqual({ kind: "other" });
	});
});
