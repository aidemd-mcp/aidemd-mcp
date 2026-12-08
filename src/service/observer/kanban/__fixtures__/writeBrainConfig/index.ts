import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Test-only: points the kanban readers at a test's kanban folder the only way they can be pointed,
 * through the kanban field of the project's brain config. Writes a frontmatter-only config under
 * `<projectRoot>/.aide/config/` and imports nothing from the module.
 */
export default async function writeBrainConfig({ projectRoot, kanbanFolder }: { projectRoot: string; kanbanFolder: string }): Promise<void> {
	await mkdir(join(projectRoot, ".aide", "config"), { recursive: true });
	await writeFile(
		join(projectRoot, ".aide", "config", "brain.aide"),
		`---
name: test
mcpServerConfig:
  command: mcpvault
  args:
    - "x"
kanban:
  source: folder
  path: ${JSON.stringify(kanbanFolder)}
---
`,
	);
}
