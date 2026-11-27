import { describe, expect, it } from "vitest";
import { formBoolean } from "@/lib/validation/form";

describe("formBoolean", () => {
  it("treats checked form values as true", () => {
    for (const v of [true, "true", "on", "1"]) expect(formBoolean.parse(v)).toBe(true);
  });

  it("treats \"false\", empty and missing values as false", () => {
    // Regression: z.coerce.boolean() turned "false" into true, so expenses
    // were always saved as personal.
    for (const v of [false, "false", "", "0", undefined, null]) expect(formBoolean.parse(v)).toBe(false);
  });
});
