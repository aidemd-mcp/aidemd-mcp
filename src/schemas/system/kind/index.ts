import * as z from "zod";

/** What a surface is: the kind of interface a component provides. The one place this list lives. */
const kindSchema = z.enum(["http", "websocket", "grpc", "queue", "database", "files", "cli", "mcp", "other"]);

export default kindSchema;
