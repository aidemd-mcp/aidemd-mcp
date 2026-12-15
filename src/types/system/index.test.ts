import { describe, it, expect, expectTypeOf } from "vitest";
import type * as z from "zod";
import type { Auth, Component, Document, Kind, Name, Surface, SurfaceReference } from "./index.js";
import {
  authSchema,
  componentSchema,
  documentSchema,
  kindSchema,
  nameSchema,
  surfaceReferenceSchema,
  surfaceSchema,
} from "@/schemas/system/index.js";

function makeSurface(overrides: Partial<Surface> = {}): Surface {
  return {
    name: "session-records",
    description: "The session records the observer reads.",
    kind: "files",
    auth: ["local-user"],
    ...overrides,
  };
}

function makeComponent(overrides: Partial<Component> = {}): Component {
  return {
    source: "https://github.com/aidemd-mcp/aidemd-mcp",
    description: "The AIDE server and its observer.",
    consumes: ["aidemd-supervisor/api/surface/supervisor-api"],
    provides: [makeSurface()],
    ...overrides,
  };
}

function makeDocument(overrides: Partial<Document> = {}): Document {
  return {
    scope: ".",
    approval: "proposed",
    name: "aidemd-suite",
    description: "The AIDE products and how they connect.",
    intent: "One place that says what the suite is made of.",
    ...overrides,
  };
}

describe("system types: derived, not restated", () => {
  it("Name equals what nameSchema hands back and takes in", () => {
    expectTypeOf<Name>().toEqualTypeOf<z.output<typeof nameSchema>>();
    expectTypeOf<Name>().toEqualTypeOf<z.input<typeof nameSchema>>();
  });

  it("Kind equals what kindSchema hands back and takes in", () => {
    expectTypeOf<Kind>().toEqualTypeOf<z.output<typeof kindSchema>>();
    expectTypeOf<Kind>().toEqualTypeOf<z.input<typeof kindSchema>>();
  });

  it("Auth equals what authSchema hands back and takes in", () => {
    expectTypeOf<Auth>().toEqualTypeOf<z.output<typeof authSchema>>();
    expectTypeOf<Auth>().toEqualTypeOf<z.input<typeof authSchema>>();
  });

  it("SurfaceReference equals what surfaceReferenceSchema hands back and takes in", () => {
    expectTypeOf<SurfaceReference>().toEqualTypeOf<z.output<typeof surfaceReferenceSchema>>();
    expectTypeOf<SurfaceReference>().toEqualTypeOf<z.input<typeof surfaceReferenceSchema>>();
  });

  it("Surface equals what surfaceSchema hands back and takes in", () => {
    expectTypeOf<Surface>().toEqualTypeOf<z.output<typeof surfaceSchema>>();
    expectTypeOf<Surface>().toEqualTypeOf<z.input<typeof surfaceSchema>>();
  });

  it("Component equals what componentSchema hands back and takes in", () => {
    expectTypeOf<Component>().toEqualTypeOf<z.output<typeof componentSchema>>();
    expectTypeOf<Component>().toEqualTypeOf<z.input<typeof componentSchema>>();
  });

  it("Document equals what documentSchema hands back and takes in", () => {
    expectTypeOf<Document>().toEqualTypeOf<z.output<typeof documentSchema>>();
    expectTypeOf<Document>().toEqualTypeOf<z.input<typeof documentSchema>>();
  });
});

describe("system types: exact field sets", () => {
  it("Surface has exactly name, description, kind, auth and docs", () => {
    expectTypeOf<keyof Surface>().toEqualTypeOf<"name" | "description" | "kind" | "auth" | "docs">();
  });

  it("Component has exactly source, description, consumes and provides", () => {
    expectTypeOf<keyof Component>().toEqualTypeOf<"source" | "description" | "consumes" | "provides">();
  });

  it("Document has exactly scope, approval, name, description and intent", () => {
    expectTypeOf<keyof Document>().toEqualTypeOf<"scope" | "approval" | "name" | "description" | "intent">();
  });
});

describe("system types: field types", () => {
  it("Name and SurfaceReference are plain strings", () => {
    expectTypeOf<Name>().toEqualTypeOf<string>();
    expectTypeOf<SurfaceReference>().toEqualTypeOf<string>();
  });

  it("Surface fields carry the vocabulary types", () => {
    expectTypeOf<Surface["kind"]>().toEqualTypeOf<Kind>();
    expectTypeOf<Surface["auth"]>().toEqualTypeOf<Auth[]>();
    expectTypeOf<Surface["name"]>().toEqualTypeOf<Name>();
    expectTypeOf<Surface["docs"]>().toEqualTypeOf<string | undefined>();
  });

  it("Component lists carry references and surfaces", () => {
    expectTypeOf<Component["consumes"]>().toEqualTypeOf<SurfaceReference[]>();
    expectTypeOf<Component["provides"]>().toEqualTypeOf<Surface[]>();
  });

  it("Document fields carry the approval choice and a name", () => {
    expectTypeOf<Document["approval"]>().toEqualTypeOf<"proposed" | "approved">();
    expectTypeOf<Document["name"]>().toEqualTypeOf<Name>();
  });
});

describe("system types: required versus optional", () => {
  it("a Surface without docs is still a Surface", () => {
    expectTypeOf<Omit<Surface, "docs">>().toExtend<Surface>();
  });

  it("a Component without consumes is not a Component", () => {
    expectTypeOf<Omit<Component, "consumes">>().not.toExtend<Component>();
  });

  it("a Document without approval is not a Document", () => {
    expectTypeOf<Omit<Document, "approval">>().not.toExtend<Document>();
  });
});

describe("system types: closed lists come from the schema", () => {
  it("Kind and Auth equal the schemas' option unions", () => {
    expectTypeOf<Kind>().toEqualTypeOf<(typeof kindSchema.options)[number]>();
    expectTypeOf<Auth>().toEqualTypeOf<(typeof authSchema.options)[number]>();
  });

  it("members extend the unions and strangers do not", () => {
    expectTypeOf<"http">().toExtend<Kind>();
    expectTypeOf<"bearer">().toExtend<Auth>();
    expectTypeOf<"rest">().not.toExtend<Kind>();
    expectTypeOf<"Bearer">().not.toExtend<Auth>();
  });
});

describe("system types: a parsed value is the type", () => {
  it("surfaceSchema.parse returns a Surface", () => {
    const parsed = surfaceSchema.parse(makeSurface());
    expect(parsed).toEqual(makeSurface());
    expectTypeOf(parsed).toEqualTypeOf<Surface>();
  });

  it("componentSchema.parse returns a Component", () => {
    const parsed = componentSchema.parse(makeComponent());
    expect(parsed).toEqual(makeComponent());
    expectTypeOf(parsed).toEqualTypeOf<Component>();
  });

  it("documentSchema.parse returns a Document", () => {
    const parsed = documentSchema.parse(makeDocument());
    expect(parsed).toEqual(makeDocument());
    expectTypeOf(parsed).toEqualTypeOf<Document>();
  });
});
