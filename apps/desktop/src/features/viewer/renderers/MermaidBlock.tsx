/**
 * A ```mermaid block drawn as a diagram. Mermaid is loaded on the first one, each diagram type
 * on its first use. It runs at its strictest level, and its SVG is shown through `<img>`, where
 * the browser runs no script, follows no link and loads nothing. While the text is not a valid diagram (being
 * typed) the source shows with a note.
 */
import { useEffect, useState } from "react";
import { useStrings } from "../../../app/strings";
import { useResolvedTheme } from "../../../app/theme/resolvedTheme";

const DEBOUNCE_MS = 250;

let nextId = 0;

interface Drawing {
  src: string;
  width: number;
}

async function draw(code: string, theme: "dark" | "light"): Promise<Drawing> {
  const { default: mermaid } = await import("mermaid");
  // `render` keeps the configuration it started with, so blocks can draw at the same time.
  mermaid.initialize({ startOnLoad: false, securityLevel: "stricter", theme: theme === "dark" ? "dark" : "default" });
  const { svg, width, height } = await mermaid.render(`mermaid-${nextId++}`, code);
  // Mermaid writes width="100%"; an <img> needs the size in the file itself.
  const sized = svg.replace('width="100%"', `width="${width}" height="${height}"`);
  return { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`, width };
}

export function MermaidBlock({ code, ...lines }: { code: string; "data-line"?: number; "data-line-end"?: number }) {
  const strings = useStrings();
  const theme = useResolvedTheme((s) => s.theme);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      draw(code, theme).then(
        (next) => {
          if (cancelled) return;
          setDrawing(next);
          setFailed(false);
        },
        () => {
          if (!cancelled) setFailed(true);
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code, theme]);

  if (failed || !drawing) {
    return (
      <pre {...lines}>
        {failed && <span className="mb-1 block font-ui text-label text-working-ink">{strings.viewer.markdown.mermaidFailed}</span>}
        <code>{code}</code>
      </pre>
    );
  }
  return (
    <div {...lines} data-testid="mermaid" className="md-mermaid">
      <img src={drawing.src} width={drawing.width || undefined} alt={strings.viewer.markdown.mermaidAlt} />
    </div>
  );
}
