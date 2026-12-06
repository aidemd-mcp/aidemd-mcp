import type { ConversationBinding, ProcessSession } from "@/service/session/records/types/index.js";

/**
 * The process's one conversation state, shared by `getSession`,
 * `bindConversation` and `resolveConversation`. Module-level on purpose: one
 * MCP server process serves one conversation, so the state must outlive every
 * tool call. Only those three helpers touch it.
 */
const state: {
	session?: ProcessSession;
	binding?: ConversationBinding;
	resolving?: Promise<ProcessSession>;
} = {};

export default state;
