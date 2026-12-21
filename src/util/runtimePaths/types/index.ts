/** The per-user runtime locations for one project. Never inside the project itself. */
export type RuntimePaths = {
	/** The project's key: `<project folder name>-<6 hex>`, also the project's folder name under the app-data root. */
	projectKey: string;
	/** The project's runtime folder: `<app data>/aidemd/<projectKey>`. */
	folder: string;
	/** `<folder>/events`, holding one JSONL event log per session. */
	eventsFolder: string;
	/** `<folder>/presence`, holding one hook presence record per Claude session. */
	presenceFolder: string;
};

/** The per-user locations shared by every project, at the app-data root. */
export type RootPaths = {
	/** The per-user app-data root: `<per-OS base>/aidemd`. */
	root: string;
	/** `<root>/observer.json`, the one running observer's published record. */
	observerFile: string;
};

/** One project's folder under the app-data root, found by listing the root. */
export type ProjectFolder = {
	/** The project's key, the folder's name. */
	projectKey: string;
	/** `<root>/<projectKey>/events`, holding that project's session logs. */
	eventsFolder: string;
	/** `<root>/<projectKey>/presence`, holding that project's hook presence records. */
	presenceFolder: string;
};

/** The per-user machine id location, shared by every project, at the app-data root. */
export type MachineIdPaths = {
	/** `<root>/machine-id`, the one per-user machine id file shared by every project. */
	file: string;
};

/** The per-user telemetry locations, shared by every project, under the app-data root. */
export type TelemetryPaths = {
	/** `<root>/telemetry.json`, the one per-user telemetry setting file. */
	settingFile: string;
	/** `<root>/telemetry/tally`, holding one folder per UTC day of tool-call tallies. */
	tallyFolder: string;
};
