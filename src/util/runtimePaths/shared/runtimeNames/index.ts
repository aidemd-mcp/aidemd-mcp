/** Name of the folder inside a project's runtime folder that holds its event logs. */
export const EVENTS_FOLDER = "events";

/** File extension of a session's event log. */
export const LOG_EXTENSION = ".jsonl";

/** Name of the folder inside a project's runtime folder that holds its archived event logs. */
export const ARCHIVE_FOLDER = "archive";

/** Name of the folder inside a project's runtime folder that holds hook presence records. */
export const PRESENCE_FOLDER = "presence";

/** Name of the project's status index file inside its runtime folder, beside events/ and presence/. */
export const STATUS_INDEX_FILE = "status-index.json";

/** File extension of a presence record, a single JSON object. */
export const RECORD_EXTENSION = ".json";

/** Name of the one observer record at the root of the per-user folder. */
export const OBSERVER_RECORD_FILE = "observer.json";

/** Name of the per-user telemetry setting file at the root of the per-user folder. */
export const TELEMETRY_SETTING_FILE = "telemetry.json";

/** Name of the one machine id file at the root of the per-user folder, holding only this machine's id. */
export const MACHINE_ID_FILE = "machine-id";

/** Name of the folder at the root of the per-user folder that holds telemetry data. */
export const TELEMETRY_FOLDER = "telemetry";

/** Name of the folder inside the telemetry folder that holds the per-process tool-call tallies. */
export const TALLY_FOLDER = "tally";
