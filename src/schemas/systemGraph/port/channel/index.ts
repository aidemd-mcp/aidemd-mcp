import port from "../index.js";
import channel from "../../component/provides/channel/index.js";

/**
 * A channel of the graph: a port carrying every field of a channel.
 */
const channelPort = port.extend(channel.shape);

export default channelPort;
