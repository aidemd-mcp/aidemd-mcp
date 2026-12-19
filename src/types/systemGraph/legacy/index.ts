/**
 * The older model's types, derived with `z.output` from the legacy schemas in
 * `src/schemas/systemGraph/legacy` (and `Auth` from the one auth method list).
 * Kept for `src/service/systemGraph/read` until it moves to the new model, then
 * deleted with the legacy schemas. The module's root index does not export them:
 * import from `@/types/systemGraph/legacy/index.js`.
 */
import type * as z from "zod";
import type {
  nameSchema,
  kindSchema,
  surfaceReferenceSchema,
  surfaceSchema,
  componentSchema,
  documentSchema,
  faultRuleSchema,
  faultSchema,
  systemIntentSchema,
  graphComponentSchema,
  componentConsumeSchema,
  componentGraphSchema,
} from "@/schemas/systemGraph/legacy/index.js";
import type { authMethod as authSchema } from "@/schemas/systemGraph/index.js";

/** A plain name: the identifier of a system, a component or a surface. */
export type Name = z.output<typeof nameSchema>;

/** A surface's kind: what sort of boundary it is, one of the format's closed list. */
export type Kind = z.output<typeof kindSchema>;

/** An authentication method a surface accepts, one of the format's closed list. */
export type Auth = z.output<typeof authSchema>;

/** A reference to a surface: a component path plus the surface's name. */
export type SurfaceReference = z.output<typeof surfaceReferenceSchema>;

/** A surface a component provides. */
export type Surface = z.output<typeof surfaceSchema>;

/** A component page's frontmatter (component.aide). */
export type Component = z.output<typeof componentSchema>;

/** The system document's frontmatter (system.aide). */
export type Document = z.output<typeof documentSchema>;

/** The rule a fault names, one of the closed list the component graph reports. */
export type FaultRule = z.output<typeof faultRuleSchema>;

/** One fault, named by the file it is about and the rule it breaks. */
export type Fault = z.output<typeof faultSchema>;

/** The system file as read: its document and its interaction sequences. */
export type SystemIntent = z.output<typeof systemIntentSchema>;

/** One component under its path, with its parent and its page. */
export type GraphComponent = z.output<typeof graphComponentSchema>;

/** One component consume, with whether it resolved. */
export type ComponentConsume = z.output<typeof componentConsumeSchema>;

/** The whole graph a system documentation project reads into. */
export type ComponentGraph = z.output<typeof componentGraphSchema>;
