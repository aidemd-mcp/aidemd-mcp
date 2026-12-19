import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";
import * as schemas from "@/schemas/systemGraph/index.js";
import type { Auth, AuthMethod, ChannelKind, Key, SurfaceKind } from "./index.js";

const here = dirname(fileURLToPath(import.meta.url));
const realSource = readFileSync(join(here, "index.ts"), "utf8");

/** Every top-level statement of a TypeScript source, printed on its own with comments removed, sorted, duplicates kept. */
function readStatements(source: string): string[] {
	const file = ts.createSourceFile("index.ts", source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
	const printer = ts.createPrinter({ removeComments: true });
	return file.statements
		.map((statement) => printer.printNode(ts.EmitHint.Unspecified, statement, file))
		.sort();
}

/** The statements the index must hold for these schema names: the two imports and one derived type per name. */
function expectedStatements(names: string[]): string[] {
	const types = names.map((name) => `export type ${name[0].toUpperCase()}${name.slice(1)} = z.output<typeof schemas.${name}>;`);
	const source = [
		'import type * as z from "zod";',
		'import type * as schemas from "@/schemas/systemGraph/index.js";',
		...types,
	].join("\n");
	return readStatements(source);
}

/** The real source with one change, which must really change it. */
function changed(from: string | RegExp, to: string): string {
	const source = realSource.replace(from, to);
	expect(source, `the real source holds ${String(from)}`).not.toBe(realSource);
	return source;
}

describe("system specification graph types", () => {
	const expected = expectedStatements(Object.keys(schemas));

	it("holds one type per exported schema, derived with z.output, and nothing else", () => {
		expect(Object.keys(schemas).length).toBeGreaterThan(0);
		expect(readStatements(realSource)).toEqual(expected);
	});

	it.each([
		["a type is removed", () => changed(/^export type Key = .*\n/m, "")],
		[
			"Surface is derived from the channel schema",
			() => changed("export type Surface = z.output<typeof schemas.surface>;", "export type Surface = z.output<typeof schemas.channel>;"),
		],
		[
			"Surface is derived with z.input",
			() => changed("export type Surface = z.output<typeof schemas.surface>;", "export type Surface = z.input<typeof schemas.surface>;"),
		],
		["a hand-written type is added", () => `${realSource}\nexport type Extra = { key: string };\n`],
		["a type is exported twice", () => `${realSource}\nexport type Key = z.output<typeof schemas.key>;\n`],
		["the legacy types are re-exported", () => `${realSource}\nexport type * from "./legacy/index.js";\n`],
		["the schemas import points at the legacy index", () => changed('"@/schemas/systemGraph/index.js"', '"@/schemas/systemGraph/legacy/index.js"')],
		["the schemas import is a value import", () => changed("import type * as schemas", "import * as schemas")],
	])("fails when %s", (_label, makeSource) => {
		expect(readStatements(makeSource())).not.toEqual(expected);
	});

	it("fails when a schema has no type", () => {
		expect(readStatements(realSource)).not.toEqual(expectedStatements([...Object.keys(schemas), "extra"]));
	});

	it("types Key as a plain string", () => {
		expectTypeOf<Key>().toEqualTypeOf<string>();
	});

	it("types Auth as the whole list, whose items are the auth methods", () => {
		expectTypeOf<Auth[number]>().toEqualTypeOf<AuthMethod>();
	});

	it("types each kind as the union of its schema's options", () => {
		expectTypeOf<SurfaceKind>().toEqualTypeOf<(typeof schemas.surfaceKind.options)[number]>();
		expectTypeOf<ChannelKind>().toEqualTypeOf<(typeof schemas.channelKind.options)[number]>();
		expectTypeOf<AuthMethod>().toEqualTypeOf<(typeof schemas.authMethod.options)[number]>();
	});
});
