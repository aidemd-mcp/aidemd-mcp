import GenericServiceError, { type DomainCode, type DomainName } from "@aidemd-mcp/service-result";
import readAccess from "./readAccess/index.js";
import shared from "./shared/index.js";

/**
 * The app's one error class. Only services create it and return it as `{ error }`.
 * Codes are reached as `ServiceError.code.<domain>.<CODE>`, with `UNEXPECTED` at the top from the package.
 */
const ServiceError = GenericServiceError.define({ readAccess, shared });

export default ServiceError;

export type { ServiceResult } from "@aidemd-mcp/service-result";

/** A service's codes: its own domain's, `shared`'s and `UNEXPECTED`, never every code in the app. */
export type ErrorCode<Domain extends DomainName<typeof ServiceError.code>> = DomainCode<typeof ServiceError.code, Domain | "shared">;
