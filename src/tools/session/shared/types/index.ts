import type { Phase } from "@/types/index.js";
import type { Holder } from "@/service/session/types/index.js";

/**
 * Whether the observer page runs, as the tools tell the agent (brief commitment 21): `running` with
 * the link the user opens, or `running: false`. It never affects the verdict.
 */
export type PagePart = { running: true; link: string } | { running: false };

/**
 * A holder of the project as the HALT names it: the check's holder plus the pipeline and open phase
 * read from its log, both null when it has no log or the log cannot be read.
 */
export type DescribedHolder = Holder & { pipeline: string | null; phase: Phase | null };
