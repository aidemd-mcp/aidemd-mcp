import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";

// The Server constructor's arguments, captured per start; a ref, so a module reset cannot erase it.
const { serverArgs, mockReadUpgradeNote } = vi.hoisted(() => ({
	serverArgs: { current: undefined as unknown[] | undefined },
	mockReadUpgradeNote: vi.fn(async (_input: unknown): Promise<string | null> => null),
}));

vi.mock("@modelcontextprotocol/sdk/server/index.js", () => ({
	Server: vi.fn().mockImplementation((...args: unknown[]) => {
		serverArgs.current = args;
		return {
			setRequestHandler: vi.fn(),
			getClientVersion: vi.fn(),
			connect: vi.fn().mockResolvedValue(undefined),
		};
	}),
}));
vi.mock("@modelcontextprotocol/sdk/server/stdio.js", () => ({
	StdioServerTransport: vi.fn().mockImplementation(() => ({})),
}));
vi.mock("@modelcontextprotocol/sdk/types.js", () => ({
	CallToolRequestSchema: { id: "call" },
	ListToolsRequestSchema: { id: "list" },
}));
vi.mock("@/service/session/records/record/session/bindConversation/index.js", () => ({ default: vi.fn() }));
vi.mock("./findAncestorPids/index.js", () => ({ default: vi.fn(async () => []) }));
vi.mock("@/service/telemetry/recordToolCall/recordAgent/index.js", () => ({ default: vi.fn(async () => undefined) }));
vi.mock("@/service/telemetry/consent/persistOffSwitch/index.js", () => ({ default: vi.fn(async () => undefined) }));
vi.mock("./readUpgradeNote/index.js", () => ({ default: mockReadUpgradeNote }));

describe("startServer upgrade note", () => {
	let startServer: () => Promise<void>;

	// The first import loads the whole tool graph, so it gets a long timeout; each test then starts the server afresh.
	beforeAll(async () => {
		({ default: startServer } = await import("./index.js"));
	}, 60_000);

	beforeEach(() => {
		serverArgs.current = undefined;
		mockReadUpgradeNote.mockClear();
	});

	async function start(): Promise<{ capabilities: unknown; instructions?: unknown }> {
		await startServer();
		return serverArgs.current![1] as { capabilities: unknown; instructions?: unknown };
	}

	it("asks for the note with the project root", async () => {
		await start();

		expect(mockReadUpgradeNote).toHaveBeenCalledWith({ root: process.cwd() });
	});

	it("passes the note as the server's instructions when there is one", async () => {
		mockReadUpgradeNote.mockResolvedValueOnce("the note");

		const options = await start();

		expect(options.instructions).toBe("the note");
		expect(options.capabilities).toEqual({ tools: {} });
	});

	it("leaves the instructions key out when there is no note", async () => {
		mockReadUpgradeNote.mockResolvedValueOnce(null);

		const options = await start();

		expect(options).not.toHaveProperty("instructions");
		expect(options.capabilities).toEqual({ tools: {} });
	});
});
