import { describe, expect, it } from "vitest";
import { ownerOf, pairTabs, restorePairs, serializePairs, splitBeside, splitTabToRight, stripTabIds, withoutTab } from "./splitLayout";

const tabs = ["a", "b", "c"];

describe("splitTabToRight", () => {
  it("puts the tab right and keeps the active tab left", () => {
    expect(splitTabToRight(tabs, "a", "c")).toEqual({ left: "a", right: "c" });
  });

  it("uses the neighbour on the left when the active tab itself moves right", () => {
    expect(splitTabToRight(tabs, "b", "b")).toEqual({ left: "c", right: "b" });
    expect(splitTabToRight(tabs, "c", "c")).toEqual({ left: "b", right: "c" });
  });

  it("needs a second tab and a known tab", () => {
    expect(splitTabToRight(["a"], "a", "a")).toBeNull();
    expect(splitTabToRight(tabs, "a", "zz")).toBeNull();
  });
});

describe("splitBeside", () => {
  it("keeps the pane left and opens its neighbour right", () => {
    expect(splitBeside(tabs, "a")).toEqual({ left: "a", right: "b" });
    expect(splitBeside(tabs, "c")).toEqual({ left: "c", right: "b" });
    expect(splitBeside(["a"], "a")).toBeNull();
  });
});

describe("split pairs", () => {
  it("pairTabs dissolves earlier pairs of either tab", () => {
    expect(pairTabs({}, "a", "b")).toEqual({ a: "b" });
    expect(pairTabs({ a: "b", c: "d" }, "c", "b")).toEqual({ c: "b" });
    expect(pairTabs({ a: "b" }, "b", "c")).toEqual({ b: "c" });
  });

  it("withoutTab drops pairs where the tab is the owner or the right half", () => {
    expect(withoutTab({ a: "b", c: "d" }, "b")).toEqual({ c: "d" });
    expect(withoutTab({ a: "b", c: "d" }, "c")).toEqual({ a: "b" });
    expect(withoutTab({ a: "b" }, "x")).toEqual({ a: "b" });
  });

  it("ownerOf and stripTabIds hide right halves behind their owner", () => {
    expect(ownerOf({ a: "c" }, "c")).toBe("a");
    expect(ownerOf({ a: "c" }, "a")).toBeNull();
    expect(stripTabIds(tabs, { a: "c" })).toEqual(["a", "b"]);
  });
});

describe("serializePairs / restorePairs", () => {
  it("round-trips pairs through tab indices", () => {
    const four = ["a", "b", "c", "d"];
    const saved = serializePairs(four, { a: "c", b: "d" });
    expect(saved).toEqual([[0, 2], [1, 3]]);
    expect(restorePairs(four, 0, saved, undefined)).toEqual({ a: "c", b: "d" });
  });

  it("reads the older single splitIndex as the active tab's pair", () => {
    expect(restorePairs(tabs, 1, undefined, 0)).toEqual({ b: "a" });
  });

  it("skips missing, equal, out-of-range, malformed and overlapping entries", () => {
    expect(restorePairs(tabs, 0, undefined, undefined)).toEqual({});
    expect(restorePairs(tabs, 1, undefined, 1)).toEqual({});
    expect(restorePairs(tabs, 0, [[0, 7], [1, 1], ["0", 2], [0.5, 1], "x"], undefined)).toEqual({});
    expect(restorePairs(tabs, 0, [[0, 1], [1, 2], [2, 0]], undefined)).toEqual({ a: "b" });
  });
});
