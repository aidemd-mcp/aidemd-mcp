import item from "../shared/item/index.js";
import keyPath from "../component/keyPath/index.js";

/**
 * A named point on a node, found by `<node>#provides/<key>` (ports as in Eclipse ELK): an item
 * plus the key path of the node that owns it.
 */
const port = item.extend({ node: keyPath });

export default port;
