/** CSV / TSV as a table (the first row is the header) or as source text. Rows are virtualized. */
import { useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useStrings } from "../../../app/strings";
import { useDocument } from "../../../stores/documentStore";
import { columnWidths, delimiterFor, parseCsv } from "./csv";
import { TextEditor } from "./TextEditor";
import type { RendererProps } from "./types";

const ROW_PX = 28;

function CsvTable({ rel, text }: { rel: string; text: string }) {
  const strings = useStrings();
  const scrollRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => parseCsv(text, delimiterFor(rel, text)), [rel, text]);
  const columns = useMemo(() => columnWidths(rows).map((ch) => `${ch}ch`).join(" "), [rows]);
  const [header, ...body] = rows;
  const virtualizer = useVirtualizer({ count: body.length, getScrollElement: () => scrollRef.current, estimateSize: () => ROW_PX, overscan: 12 });

  if (!header) return <div className="p-3 text-xs text-muted">{strings.viewer.csv.empty}</div>;
  const cells = (row: readonly string[], role: "columnheader" | "cell") =>
    header.concat(row.slice(header.length)).map((_, i) => (
      <span key={i} role={role} title={row[i]} className="truncate px-3 leading-7">
        {row[i] ?? ""}
      </span>
    ));

  return (
    <div ref={scrollRef} role="table" aria-rowcount={rows.length} data-testid="csv-table" className="h-full overflow-auto font-mono text-small text-text">
      <div className="min-w-max">
        <div role="row" className="sticky top-0 z-10 grid border-b border-border bg-surface-3 font-semibold" style={{ gridTemplateColumns: columns }}>
          {cells(header, "columnheader")}
        </div>
        <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => (
            <div
              key={item.index}
              role="row"
              aria-rowindex={item.index + 2}
              className="absolute left-0 top-0 grid h-7 border-b border-border-subtle hover:bg-surface-3"
              style={{ gridTemplateColumns: columns, transform: `translateY(${item.start}px)` }}
            >
              {cells(body[item.index]!, "cell")}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CsvView({ workspaceId, rel, mode }: RendererProps) {
  const strings = useStrings();
  const doc = useDocument(workspaceId, rel);
  if (mode === "edit") return <TextEditor workspaceId={workspaceId} rel={rel} />;
  if (!doc || doc.status === "loading") return <div className="p-3 text-xs text-muted">{strings.loading}</div>;
  if (doc.status === "error") return <div className="p-3 text-xs text-blocked">{strings.errors.forCode(doc.error?.code ?? "io")}</div>;
  return <CsvTable rel={rel} text={doc.text} />;
}
