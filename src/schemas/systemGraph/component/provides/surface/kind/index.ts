import * as z from "zod";

/** The kinds a surface can be. The one place this list lives. */
const surfaceKind = z.enum(["http", "websocket", "grpc", "files", "cli", "mcp", "other"]);

export default surfaceKind;
