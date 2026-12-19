import * as z from "zod";
import channel from "./channel/index.js";
import surface from "./surface/index.js";

/** A provides item: a surface or a channel, told apart by `type`. Carries no id; each branch has its own. */
const providesItem = z.discriminatedUnion("type", [surface, channel]);

export default providesItem;
