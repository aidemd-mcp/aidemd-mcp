/**
 * The read-access vocabulary: the folders outside the project that this server
 * process allows for reading, each recorded with why it was allowed. Declarations
 * only, no runtime value. The state's `readAccess` key and `src/service/readAccess`
 * use these types. Consumers import from `@/types/readAccess/index.js`.
 */

/** The closed list of reasons a folder can be allowed for reading; the one place the reasons are written as a type. */
export type AllowReason = "system-root" | "system-component" | "contract" | "user-request";

/**
 * One allowed folder: its display label, why it was allowed, and that reason's details.
 * The folder's own path is the key in `ReadAccessState.allowed`, so it is not a field here.
 * A user-request allow must carry `details`, which are the user's own words.
 */
export type AllowedFolder =
  | { readonly label: string; readonly reason: "user-request"; readonly details: string }
  | { readonly label: string; readonly reason: Exclude<AllowReason, "user-request">; readonly details?: string };

/** What the app's state holds for read access: every allowed folder, keyed by its path. */
export type ReadAccessState = { readonly allowed: Readonly<Record<string, AllowedFolder>> };
