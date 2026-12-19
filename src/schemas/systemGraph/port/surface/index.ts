import port from "../index.js";
import surface from "../../component/provides/surface/index.js";

/**
 * A surface of the graph: a port carrying every field of a surface.
 */
const surfacePort = port.extend(surface.shape);

export default surfacePort;
