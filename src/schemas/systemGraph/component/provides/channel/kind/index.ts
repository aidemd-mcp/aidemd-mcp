import * as z from "zod";

/** The kinds a channel can be: read by polling or by listening. The one place this list lives. */
const channelKind = z.enum(["poll", "listen"]);

export default channelKind;
