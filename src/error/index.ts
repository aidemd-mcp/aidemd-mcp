import GenericServiceError, { type DomainCode, type DomainName } from "@aidemd-mcp/service-result";
import machineId from "./machineId/index.js";
import readAccess from "./readAccess/index.js";
import shared from "./shared/index.js";
import systemGraph from "./systemGraph/index.js";

/**
 * The app's one error class. Only services create it and return it as `{ error }`.
 * Entries are reached as `ServiceError.error.<domain>.<CODE>` (each `{ code, details }`, the text coming from the list), with `UNEXPECTED` at the top from the package.
 */
const ServiceError = GenericServiceError.define({ machineId, readAccess, shared, systemGraph });

export default ServiceError;

export type { ServiceResult } from "@aidemd-mcp/service-result";

/** A service's codes: its own domain's, `shared`'s and `UNEXPECTED`, never every code in the app. */
export type ErrorCode<Domain extends DomainName<typeof ServiceError.error>> = DomainCode<typeof ServiceError.error, Domain | "shared">;
