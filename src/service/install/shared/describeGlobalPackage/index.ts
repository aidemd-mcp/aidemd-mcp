import type { GlobalInstall, GlobalPackageStatus } from "@/types/index.js";
import aidePackage from "../aidePackage/index.js";

type StateOf<Union extends { state: string }, State extends string> = Extract<Union, { state: State }>;

/**
 * Maps the internal global-install answer to the wire form a tool result shows
 * the agent: the package name and the state, plus the install command for
 * `missing` and the reason for `unchecked`. `entry`, `root` and `formerName` are
 * dropped, since they never reach a tool result. A caller that has already narrowed
 * the answer to one state gets that state's wire form back.
 */
export default function describeGlobalPackage(globalInstall: StateOf<GlobalInstall, "installed">): StateOf<GlobalPackageStatus, "installed">;
export default function describeGlobalPackage(globalInstall: StateOf<GlobalInstall, "missing">): StateOf<GlobalPackageStatus, "missing">;
export default function describeGlobalPackage(globalInstall: StateOf<GlobalInstall, "unchecked">): StateOf<GlobalPackageStatus, "unchecked">;
export default function describeGlobalPackage(globalInstall: GlobalInstall): GlobalPackageStatus;
export default function describeGlobalPackage(globalInstall: GlobalInstall): GlobalPackageStatus {
	const name = aidePackage.name;
	switch (globalInstall.state) {
		case "installed":
			return { name, state: "installed" };
		case "missing":
			return { name, state: "missing", installCommand: globalInstall.installCommand };
		case "unchecked":
			return { name, state: "unchecked", reason: globalInstall.reason };
	}
}
