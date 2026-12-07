import consentTurnOn from "@/service/telemetry/consent/turnOn/index.js";
import noticeText from "@/service/telemetry/consent/noticeText/index.js";
import describeSwitch from "@/cli/telemetry/describeSwitch/index.js";

/**
 * `aidemd-mcp telemetry on`: asks consent to turn telemetry on and says what
 * happened. When this `on` records the notice for the first time it prints the
 * notice text (the one every surface shares) before the confirmation, so typing
 * it counts as seeing the notice because the user was shown it. It is refused
 * (naming the deciding switch, exit 1, no notice) in CI, without a terminal, or
 * while an off switch is still set in this shell, so a printed notice always
 * reaches an interactive terminal.
 *
 * @param interactive Whether stdout is a terminal.
 * @param write Line writer for stdout.
 */
export default async function turnOn({
	interactive,
	write,
}: {
	interactive: boolean;
	write: (line: string) => void;
}): Promise<number> {
	const result = await consentTurnOn({ interactive });
	if (result.outcome === "refused") {
		write(`Telemetry stays off: ${describeSwitch(result.decidedBy)}.`);
		return 1;
	}
	if (result.outcome === "turned-on" && result.noticeRecorded) write(noticeText);
	write("Telemetry is on.");
	return 0;
}
