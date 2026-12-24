import { describe, expect, it } from "vitest";
import { displayPath, isOutsideRel, outsidePathOf, outsideRel } from "./outsidePath";

describe("outside rels", () => {
  it("round-trips Windows and Unix paths", () => {
    expect(outsideRel("C:\\Users\\a\\plan.md")).toBe("//C:/Users/a/plan.md");
    expect(outsidePathOf(outsideRel("/home/a/plan.md"))).toBe("/home/a/plan.md");
  });

  it("leaves workspace rels alone", () => {
    expect(isOutsideRel("docs/plan.md")).toBe(false);
    expect(displayPath("docs/plan.md")).toBe("docs/plan.md");
    expect(displayPath("//C:/x.md")).toBe("C:/x.md");
  });
});
