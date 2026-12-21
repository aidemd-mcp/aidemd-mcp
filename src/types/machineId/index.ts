/**
 * The machine id vocabulary: how the tools report this machine's id and what became
 * of its file. Declarations only, no runtime value. `aide_info` reads with
 * `MachineIdReading`; `aide_init`, `aide_upgrade` and `aidemd-mcp init` report with
 * `MachineIdSetup`. Consumers import from `@/types/machineId/index.js`.
 */

/** An existing id file that cannot be used: `file` is its absolute path, `message` the service's fixed end-user text. */
export type MachineIdFault = { state: "unreadable" | "broken"; file: string; message: string };

/** What a read-only report says about this machine's id (aide_info): present, none yet, or a fault. */
export type MachineIdReading =
  | { state: "present"; id: string; file: string }
  | { state: "none"; file: string }
  | MachineIdFault;

/** What a call that creates a missing id says (aide_init, aide_upgrade, `aidemd-mcp init`): present, created, a fault, or not created. */
export type MachineIdSetup =
  | { state: "present"; id: string; file: string }
  | { state: "created"; id: string; file: string }
  | MachineIdFault
  | { state: "not-created"; file: string; message: string };
