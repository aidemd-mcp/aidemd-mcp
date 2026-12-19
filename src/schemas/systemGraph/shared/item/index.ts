import * as z from "zod";
import key from "../key/index.js";

/** The base every object type that sits in a list extends: an object named by its `key`. */
const item = z.strictObject({ key });

export default item;
