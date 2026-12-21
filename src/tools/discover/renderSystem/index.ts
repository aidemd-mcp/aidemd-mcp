import type { Reading } from "@/types/systemGraph/read/index.js";

/**
 * Whether a project-relative path is in scope: `target` is `"."` for the whole project, a component
 * folder, or one file's path.
 */
function inScope(path: string, target: string): boolean {
	return target === "." || path === target || path.startsWith(`${target}/`);
}

/**
 * Render a system documentation project's files as written, for the part of the project `target` names.
 *
 * Pure: no I/O, and it never throws on a broken reading. `target` is a POSIX path relative to the
 * system project's root, `"."` meaning the whole project; a path counts when it equals `target` or
 * starts with `target + "/"`. The files in scope come in the order the reading gives them.
 *
 * Output, joined with a line break: the title and the file count; then per file a header
 * `=== <label> · <path> ===` (the label is the file's key path, or `system` for `.aide/system.aide`)
 * followed by the file's text, or `(could not be read: <code>)` when the disk refused it; then, when
 * any broken rule of the reading names a file in scope, `Broken (<k>):` with one line per issue.
 * Suspect issues are not shown: they are aide_validate's to report. A scope with no file returns
 * `No system or component files under <target>.`, followed by the broken block when one applies.
 *
 * The files' text is never changed: no trimming, no re-indenting, no line endings added or removed.
 */
export default function renderSystem({ reading, target, title }: { reading: Reading; target: string; title: string }): string {
	const files = reading.files.filter((file) => inScope(file.path, target));
	const broken = reading.issues.filter((issue) => issue.kind === "broken-rule" && inScope(issue.file, target));

	const lines: string[] = [];
	if (files.length === 0) {
		lines.push(`No system or component files under ${target}.`);
	} else {
		lines.push(`${title} — ${files.length} ${files.length === 1 ? "file" : "files"}`, "");
		for (const file of files) {
			lines.push(`=== ${file.keyPath ?? "system"} · ${file.path} ===`);
			lines.push("text" in file ? file.text : `(could not be read: ${file.unreadable})`);
		}
	}

	if (broken.length > 0) {
		lines.push("", `Broken (${broken.length}):`);
		for (const issue of broken) lines.push(`  ${issue.file} — ${issue.message}`);
	}

	return lines.join("\n");
}
