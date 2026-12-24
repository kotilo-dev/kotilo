import { describe, expect, it } from "vitest";
import { columnWidths, delimiterFor, parseCsv } from "./csv";

describe("parseCsv", () => {
  it("reads quotes, doubled quotes and line breaks inside quotes", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n"two\nlines",3\n', ",")).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["two\nlines", "3"],
    ]);
  });

  it("keeps empty cells, skips blank lines and reads a last line without a line break", () => {
    expect(parseCsv("a;;c\n\n;1;", ";")).toEqual([
      ["a", "", "c"],
      ["", "1", ""],
    ]);
    expect(parseCsv("", ",")).toEqual([]);
  });

  it("keeps a quote inside an unquoted cell", () => {
    expect(parseCsv('5" pipe,1', ",")).toEqual([['5" pipe', "1"]]);
  });
});

describe("delimiterFor", () => {
  it("detects the delimiter from the header, ignoring quoted ones", () => {
    expect(delimiterFor("a.csv", "x,y,z\n1;2;3;4")).toBe(",");
    expect(delimiterFor("a.csv", '"a,b,c";d;e\n')).toBe(";");
    expect(delimiterFor("a.TSV", "a,b\tc")).toBe("\t");
    expect(delimiterFor("a.csv", "single")).toBe(",");
  });
});

it("gives every column a width, also those only later rows have", () => {
  const rows = Array.from({ length: 300 }, () => ["a"]);
  rows.push(["a", "b", "c"]);
  expect(columnWidths(rows)).toHaveLength(3);
});
