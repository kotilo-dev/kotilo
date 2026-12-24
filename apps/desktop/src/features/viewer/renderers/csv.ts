/** CSV / TSV text → rows (RFC 4180: quoted fields, doubled quotes, line breaks inside quotes). */

/** Tab for `.tsv`; otherwise the most frequent of `,` `;` and tab in the first line, outside quotes. */
export function delimiterFor(rel: string, text: string): string {
  if (rel.toLowerCase().endsWith(".tsv")) return "\t";
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === "\n") break;
    else if (!quoted && ch in counts) counts[ch]! += 1;
  }
  return Object.entries(counts).reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;
  const endRow = () => {
    row.push(field);
    // A blank line is not a row with one empty cell.
    if (row.length > 1 || field !== "") rows.push(row);
    row = [];
    field = "";
  };
  while (i < text.length) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") endRow();
    else if (ch !== "\r") field += ch;
    i++;
  }
  endRow();
  return rows;
}

/** Room for the cell padding. */
const PAD_CH = 4;
const MIN_CH = 6;
const MAX_CH = 40;
const SAMPLE_ROWS = 200;

/** Column widths in characters, from the first rows. */
export function columnWidths(rows: readonly string[][]): number[] {
  const widths: number[] = [];
  for (const row of rows.slice(0, SAMPLE_ROWS)) {
    row.forEach((cell, i) => {
      widths[i] = Math.min(MAX_CH, Math.max(widths[i] ?? MIN_CH, cell.length + PAD_CH));
    });
  }
  // Longer rows further down still get columns.
  const count = rows.reduce((max, row) => Math.max(max, row.length), 0);
  while (widths.length < count) widths.push(MIN_CH * 2);
  return widths;
}
