import * as z from "zod";

/** How a caller proves itself to a surface. The one place this list lives. */
const authSchema = z.enum([
	"none",
	"api-key",
	"basic",
	"bearer",
	"session",
	"oauth2",
	"oidc",
	"mtls",
	"signature",
	"one-time-code",
	"local-user",
	"other",
]);

export default authSchema;
