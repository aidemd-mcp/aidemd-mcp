import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as z from "zod";
import { component, system } from "@/schemas/systemGraph/index.js";

/**
 * The last step of `npm run build:contract`: writes the JSON Schema for system.aide and
 * component.aide into the built contract package. It runs once on import and stops. The
 * package folder is under process.cwd(), which npm starts at the repo root, so a test can
 * point it at a temp folder. A missing package.json or dist throws and ends the run with exit 1.
 */
const folder = join(process.cwd(), "packages/system-specification-graph-contract");
const { name, version } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));

for (const [key, schema] of Object.entries({ system, component })) {
	const { $schema, ...rest } = z.toJSONSchema(schema, { io: "input" });
	const document = { $schema, $id: `https://unpkg.com/${name}@${version}/dist/${key}.schema.json`, title: `${key}.aide`, ...rest };
	writeFileSync(join(folder, "dist", `${key}.schema.json`), JSON.stringify(document, null, 2) + "\n");
}
