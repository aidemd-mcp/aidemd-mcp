import port from "../index.js";
import publishesItem from "../../component/publishes/index.js";

/**
 * A published package of the graph: a port carrying every field of a publishes item.
 */
const publishesPort = port.extend(publishesItem.shape);

export default publishesPort;
