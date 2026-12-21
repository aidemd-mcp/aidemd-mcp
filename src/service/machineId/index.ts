import create from "./create/index.js";
import read from "./read/index.js";

/**
 * The machine id service: one random id per machine, kept in a file in the
 * per-user folder. Two operations:
 * - `read`: returns this machine's id, or `null` when there is none yet; never changes anything.
 * - `create`: writes one id when none exists and never replaces one.
 *
 * Callers outside this module import this object and nothing deeper.
 */
export default { read, create };
