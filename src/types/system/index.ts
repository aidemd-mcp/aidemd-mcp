/**
 * The system documentation format's type vocabulary. Every type is derived from
 * the zod schemas in `src/schemas/system` with `z.output`, nothing is written by
 * hand, so a change to a schema reaches every consumer. Consumers import from
 * `@/types/system/index.js`.
 */
import type * as z from "zod";
import type {
  nameSchema,
  kindSchema,
  authSchema,
  surfaceReferenceSchema,
  surfaceSchema,
  componentSchema,
  documentSchema,
} from "@/schemas/system/index.js";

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
