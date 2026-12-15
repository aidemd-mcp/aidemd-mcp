/**
 * The system documentation format: the zod schemas for the frontmatter of
 * system.aide and component.aide, and the plain-name, text, kind, auth, source
 * and surface-reference vocabulary they are built from. This is the one source
 * the format's types derive from (in `src/types/system`), so every reader,
 * writer and checker validates against these definitions.
 */
export { default as nameSchema } from "./name/index.js";
export { default as textSchema } from "./text/index.js";
export { default as kindSchema } from "./kind/index.js";
export { default as authSchema } from "./auth/index.js";
export { default as sourceSchema } from "./source/index.js";
export { default as surfaceReferenceSchema } from "./surfaceReference/index.js";
export { default as surfaceSchema } from "./surface/index.js";
export { default as componentSchema } from "./component/index.js";
export { default as documentSchema } from "./document/index.js";
