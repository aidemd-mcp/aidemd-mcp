import { describe, it, expect, expectTypeOf } from "vitest";
import type * as z from "zod";
import type {
  Auth,
  Component,
  ComponentConsume,
  ComponentGraph,
  Document,
  Fault,
  FaultRule,
  GraphComponent,
  Kind,
  Name,
  Surface,
  SurfaceReference,
  SystemIntent,
} from "./index.js";
import {
  componentConsumeSchema,
  componentGraphSchema,
  componentSchema,
  documentSchema,
  faultRuleSchema,
  faultSchema,
  graphComponentSchema,
  kindSchema,
  nameSchema,
  surfaceReferenceSchema,
  surfaceSchema,
  systemIntentSchema,
} from "@/schemas/systemGraph/legacy/index.js";
import { authMethod as authSchema } from "@/schemas/systemGraph/index.js";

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

function makeFault(overrides: Partial<Fault> = {}): Fault {
  return {
    file: "component/aidemd-mcp/component.aide",
    rule: "invalid-field",
    message: "The field is not valid.",
    ...overrides,
  };
}

function makeSystemIntent(overrides: Partial<SystemIntent> = {}): SystemIntent {
  return {
    file: ".aide/system.aide",
    document: makeDocument(),
    interactionSequences: ["The observer reads the session records."],
    ...overrides,
  };
}

function makeGraphComponent(overrides: Partial<GraphComponent> = {}): GraphComponent {
  return {
    path: "aidemd-mcp",
    parent: null,
    file: "component/aidemd-mcp/component.aide",
    page: makeComponent(),
    ...overrides,
  };
}

function makeComponentConsume(overrides: Partial<ComponentConsume> = {}): ComponentConsume {
  return {
    consumer: "aidemd-mcp",
    reference: "aidemd-supervisor/api/surface/supervisor-api",
    provider: "aidemd-supervisor/api",
    surface: "supervisor-api",
    resolution: "resolved",
    ...overrides,
  };
}

function makeGraph(overrides: Partial<ComponentGraph> = {}): ComponentGraph {
  return {
    system: makeSystemIntent(),
    components: [makeGraphComponent()],
    consumes: [makeComponentConsume()],
    faults: [makeFault()],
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

  it("FaultRule equals what faultRuleSchema hands back and takes in", () => {
    expectTypeOf<FaultRule>().toEqualTypeOf<z.output<typeof faultRuleSchema>>();
    expectTypeOf<FaultRule>().toEqualTypeOf<z.input<typeof faultRuleSchema>>();
  });

  it("Fault equals what faultSchema hands back and takes in", () => {
    expectTypeOf<Fault>().toEqualTypeOf<z.output<typeof faultSchema>>();
    expectTypeOf<Fault>().toEqualTypeOf<z.input<typeof faultSchema>>();
  });

  it("SystemIntent equals what systemIntentSchema hands back and takes in", () => {
    expectTypeOf<SystemIntent>().toEqualTypeOf<z.output<typeof systemIntentSchema>>();
    expectTypeOf<SystemIntent>().toEqualTypeOf<z.input<typeof systemIntentSchema>>();
  });

  it("GraphComponent equals what graphComponentSchema hands back and takes in", () => {
    expectTypeOf<GraphComponent>().toEqualTypeOf<z.output<typeof graphComponentSchema>>();
    expectTypeOf<GraphComponent>().toEqualTypeOf<z.input<typeof graphComponentSchema>>();
  });

  it("ComponentConsume equals what componentConsumeSchema hands back and takes in", () => {
    expectTypeOf<ComponentConsume>().toEqualTypeOf<z.output<typeof componentConsumeSchema>>();
    expectTypeOf<ComponentConsume>().toEqualTypeOf<z.input<typeof componentConsumeSchema>>();
  });

  it("ComponentGraph equals what componentGraphSchema hands back and takes in", () => {
    expectTypeOf<ComponentGraph>().toEqualTypeOf<z.output<typeof componentGraphSchema>>();
    expectTypeOf<ComponentGraph>().toEqualTypeOf<z.input<typeof componentGraphSchema>>();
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

  it("Fault has exactly file, rule, message, field, component and surface", () => {
    expectTypeOf<keyof Fault>().toEqualTypeOf<"file" | "rule" | "message" | "field" | "component" | "surface">();
  });

  it("SystemIntent has exactly file, document and interactionSequences", () => {
    expectTypeOf<keyof SystemIntent>().toEqualTypeOf<"file" | "document" | "interactionSequences">();
  });

  it("GraphComponent has exactly path, parent, file and page", () => {
    expectTypeOf<keyof GraphComponent>().toEqualTypeOf<"path" | "parent" | "file" | "page">();
  });

  it("ComponentConsume has exactly consumer, reference, provider, surface and resolution", () => {
    expectTypeOf<keyof ComponentConsume>().toEqualTypeOf<
      "consumer" | "reference" | "provider" | "surface" | "resolution"
    >();
  });

  it("ComponentGraph has exactly system, components, consumes and faults", () => {
    expectTypeOf<keyof ComponentGraph>().toEqualTypeOf<"system" | "components" | "consumes" | "faults">();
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

  it("Fault fields carry the rule and the optional pointers", () => {
    expectTypeOf<Fault["rule"]>().toEqualTypeOf<FaultRule>();
    expectTypeOf<Fault["surface"]>().toEqualTypeOf<SurfaceReference | undefined>();
    expectTypeOf<Fault["field"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<Fault["component"]>().toEqualTypeOf<string | undefined>();
  });

  it("SystemIntent fields carry the document and the sequences", () => {
    expectTypeOf<SystemIntent["document"]>().toEqualTypeOf<Document | null>();
    expectTypeOf<SystemIntent["interactionSequences"]>().toEqualTypeOf<string[]>();
  });

  it("GraphComponent fields carry the page and the parent path", () => {
    expectTypeOf<GraphComponent["page"]>().toEqualTypeOf<Component | null>();
    expectTypeOf<GraphComponent["parent"]>().toEqualTypeOf<string | null>();
  });

  it("ComponentConsume fields carry the reference, the surface and the resolution", () => {
    expectTypeOf<ComponentConsume["reference"]>().toEqualTypeOf<SurfaceReference>();
    expectTypeOf<ComponentConsume["surface"]>().toEqualTypeOf<Name>();
    expectTypeOf<ComponentConsume["resolution"]>().toEqualTypeOf<"resolved" | "unresolved" | "provider-invalid">();
  });

  it("ComponentGraph carries the system and the three lists", () => {
    expectTypeOf<ComponentGraph["system"]>().toEqualTypeOf<SystemIntent | null>();
    expectTypeOf<ComponentGraph["components"]>().toEqualTypeOf<GraphComponent[]>();
    expectTypeOf<ComponentGraph["consumes"]>().toEqualTypeOf<ComponentConsume[]>();
    expectTypeOf<ComponentGraph["faults"]>().toEqualTypeOf<Fault[]>();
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

  it("a Fault without field, component and surface is still a Fault", () => {
    expectTypeOf<Omit<Fault, "field" | "component" | "surface">>().toExtend<Fault>();
  });

  it("a GraphComponent without parent is not a GraphComponent", () => {
    expectTypeOf<Omit<GraphComponent, "parent">>().not.toExtend<GraphComponent>();
  });

  it("a ComponentGraph without faults is not a ComponentGraph", () => {
    expectTypeOf<Omit<ComponentGraph, "faults">>().not.toExtend<ComponentGraph>();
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

  it("FaultRule equals the schema's option union", () => {
    expectTypeOf<FaultRule>().toEqualTypeOf<(typeof faultRuleSchema.options)[number]>();
  });

  it("a rule extends FaultRule and a misspelled one does not", () => {
    expectTypeOf<"missing-parent">().toExtend<FaultRule>();
    expectTypeOf<"missing_parent">().not.toExtend<FaultRule>();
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

  it("faultSchema.parse returns a Fault", () => {
    const parsed = faultSchema.parse(makeFault());
    expect(parsed).toEqual(makeFault());
    expectTypeOf(parsed).toEqualTypeOf<Fault>();
  });

  it("componentGraphSchema.parse returns a ComponentGraph", () => {
    const parsed = componentGraphSchema.parse(makeGraph());
    expect(parsed).toEqual(makeGraph());
    expectTypeOf(parsed).toEqualTypeOf<ComponentGraph>();
  });
});
