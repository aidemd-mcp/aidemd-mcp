import { describe, it, expect, expectTypeOf } from "vitest";
import type { AllowReason, AllowedFolder, ReadAccessState } from "./index.js";

type UserRequestFolder = Extract<AllowedFolder, { reason: "user-request" }>;
type OtherFolder = Exclude<AllowedFolder, { reason: "user-request" }>;

function makeUserRequest(overrides: Partial<UserRequestFolder> = {}): UserRequestFolder {
  return {
    label: "Exports",
    reason: "user-request",
    details: "Read the export folder in Downloads for the report.",
    ...overrides,
  };
}

function makeSystemRoot(overrides: Partial<OtherFolder> = {}): OtherFolder {
  return {
    label: "Aide root",
    reason: "system-root",
    ...overrides,
  };
}

describe("readAccess types: the reason list", () => {
  it("AllowReason is exactly the four reasons", () => {
    expectTypeOf<AllowReason>().toEqualTypeOf<"system-root" | "system-component" | "contract" | "user-request">();
  });

  it("AllowedFolder's reason covers every AllowReason and nothing else", () => {
    expectTypeOf<AllowedFolder["reason"]>().toEqualTypeOf<AllowReason>();
  });

  it("a free-text reason does not compile", () => {
    // @ts-expect-error "related" is not an AllowReason
    const folder: AllowedFolder = { label: "x", reason: "related" };
    expect(folder.reason).toBe("related");
  });
});

describe("readAccess types: details by reason", () => {
  it("a user-request allow without details does not compile", () => {
    // @ts-expect-error a user-request allow must carry details
    const folder: AllowedFolder = { label: "x", reason: "user-request" };
    expect(folder.label).toBe("x");
  });

  it("a user-request allow with details compiles", () => {
    const folder: AllowedFolder = makeUserRequest();
    expect(folder.details).toBe("Read the export folder in Downloads for the report.");
  });

  it("narrowing on reason gives details as string for user-request and optional otherwise", () => {
    const readDetails = (folder: AllowedFolder): string | undefined => {
      if (folder.reason === "user-request") {
        expectTypeOf(folder.details).toEqualTypeOf<string>();
        return folder.details;
      }
      expectTypeOf(folder.details).toEqualTypeOf<string | undefined>();
      return folder.details;
    };
    expect(readDetails(makeUserRequest())).toBe("Read the export folder in Downloads for the report.");
    expect(readDetails(makeSystemRoot())).toBeUndefined();
  });

  it("system-root, system-component and contract take details or leave them out", () => {
    const reasons: OtherFolder["reason"][] = ["system-root", "system-component", "contract"];
    for (const reason of reasons) {
      const bare: AllowedFolder = makeSystemRoot({ reason });
      const detailed: AllowedFolder = makeSystemRoot({ reason, details: "Named by the system document." });
      expect(bare.details).toBeUndefined();
      expect(detailed.details).toBe("Named by the system document.");
    }
  });
});

describe("readAccess types: shape", () => {
  it("AllowedFolder has no path key, the path is the record key", () => {
    expectTypeOf<keyof AllowedFolder>().toEqualTypeOf<"label" | "reason" | "details">();
  });

  it("every AllowedFolder field is readonly", () => {
    const folder: AllowedFolder = makeUserRequest();
    // @ts-expect-error label is readonly
    folder.label = "y";
    // @ts-expect-error reason is readonly
    folder.reason = "contract";
    expect(folder).toBeDefined();
  });

  it("ReadAccessState's allowed is a readonly record of AllowedFolder keyed by path", () => {
    expectTypeOf<ReadAccessState["allowed"]>().toEqualTypeOf<Readonly<Record<string, AllowedFolder>>>();
  });

  it("the state's start value is assignable", () => {
    const start: ReadAccessState = { allowed: {} };
    expect(start.allowed).toEqual({});
  });

  it("the allowed record cannot be written to", () => {
    const state: ReadAccessState = { allowed: { "/x": makeSystemRoot() } };
    // @ts-expect-error the allowed record is readonly
    state.allowed["/y"] = makeSystemRoot();
    expect(state.allowed["/x"]).toEqual(makeSystemRoot());
  });
});
