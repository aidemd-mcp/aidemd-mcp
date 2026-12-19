import type { ChannelPort, PublishesPort, Reference, SurfacePort } from "@/types/systemGraph/index.js";

/**
 * The reference that names a port: `<node>#provides/<key>` for a surface or a channel, and
 * `<node>#publishes/<key>` for a published package. A port with a `type` is a provides item; one
 * without is a publishes item, because a package has no `type`.
 */
export default function toReference({ port }: { port: SurfacePort | ChannelPort | PublishesPort }): Reference {
	const list = "type" in port ? "provides" : "publishes";
	return `${port.node}#${list}/${port.key}`;
}
