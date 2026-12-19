/**
 * The older model of the system documentation format, as zod schemas: the component
 * page, the document and the component graph read from them. It is kept until its
 * consumers (`src/types/systemGraph` and `src/service/systemGraph/read`) move off it,
 * and the module's root index does not export it. Consumers import from
 * `@/schemas/systemGraph/legacy/index.js`.
 */
export { default as nameSchema } from "./name/index.js";
export { default as kindSchema } from "./kind/index.js";
export { default as surfaceReferenceSchema } from "./surfaceReference/index.js";
export { default as surfaceSchema } from "./surface/index.js";
export { default as componentSchema } from "./component/index.js";
export { default as documentSchema } from "./document/index.js";
export { default as faultRuleSchema } from "./graph/fault/rule/index.js";
export { default as faultSchema } from "./graph/fault/index.js";
export { default as systemIntentSchema } from "./graph/systemIntent/index.js";
export { default as graphComponentSchema } from "./graph/component/index.js";
export { default as componentConsumeSchema } from "./graph/consume/index.js";
export { default as componentGraphSchema } from "./graph/index.js";
