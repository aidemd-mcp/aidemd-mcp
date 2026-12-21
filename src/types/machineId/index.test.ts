import { describe, it, expect, expectTypeOf } from "vitest";
import type { MachineIdFault, MachineIdReading, MachineIdSetup } from "./index.js";

describe("machineId types: states", () => {
  it("MachineIdReading is exactly present, none, unreadable and broken", () => {
    expectTypeOf<MachineIdReading["state"]>().toEqualTypeOf<"present" | "none" | "unreadable" | "broken">();
  });

  it("MachineIdSetup is exactly present, created, unreadable, broken and not-created", () => {
    expectTypeOf<MachineIdSetup["state"]>().toEqualTypeOf<
      "present" | "created" | "unreadable" | "broken" | "not-created"
    >();
  });

  it("a reading never says created or not-created", () => {
    // @ts-expect-error a read-only report cannot say created
    const reading: MachineIdReading = { state: "created", id: "x", file: "/f" };
    expect(reading.state).toBe("created");
  });

  it("a setup never says none", () => {
    // @ts-expect-error a call that creates cannot say none
    const setup: MachineIdSetup = { state: "none", file: "/f" };
    expect(setup.state).toBe("none");
  });
});

describe("machineId types: fields", () => {
  it("every member of both shapes carries file as a string", () => {
    expectTypeOf<MachineIdReading["file"]>().toEqualTypeOf<string>();
    expectTypeOf<MachineIdSetup["file"]>().toEqualTypeOf<string>();
  });

  it("the members with an id are exactly present and created", () => {
    type WithId<T extends { state: string }> = Extract<T, { id: string }>["state"];
    expectTypeOf<WithId<MachineIdReading>>().toEqualTypeOf<"present">();
    expectTypeOf<WithId<MachineIdSetup>>().toEqualTypeOf<"present" | "created">();
  });

  it("the members with a message are exactly the faults and not-created", () => {
    type WithMessage<T extends { state: string }> = Extract<T, { message: string }>["state"];
    expectTypeOf<WithMessage<MachineIdReading>>().toEqualTypeOf<MachineIdFault["state"]>();
    expectTypeOf<WithMessage<MachineIdSetup>>().toEqualTypeOf<MachineIdFault["state"] | "not-created">();
  });

  it("a fault carries file and message", () => {
    const fault: MachineIdFault = { state: "broken", file: "/f", message: "The id file is broken." };
    expectTypeOf(fault).toEqualTypeOf<{ state: "unreadable" | "broken"; file: string; message: string }>();
    expect(fault.file).toBe("/f");
  });

  it("narrowing on state gives id on present and none on none", () => {
    const readId = (reading: MachineIdReading): string | undefined => {
      if (reading.state === "present") {
        expectTypeOf(reading.id).toEqualTypeOf<string>();
        return reading.id;
      }
      return undefined;
    };
    expect(readId({ state: "present", id: "abc", file: "/f" })).toBe("abc");
    expect(readId({ state: "none", file: "/f" })).toBeUndefined();
  });
});
