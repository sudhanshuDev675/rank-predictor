"use client";

import katex from "katex";
import { useMemo } from "react";

interface MathSegment {
  type: "text" | "inline" | "display";
  content: string;
}

function splitMathSegments(input: string): MathSegment[] {
  if (!input) return [];
  const pattern = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$)/g;
  const segments: MathSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", content: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({ type: "display", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      segments.push({ type: "display", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\(") && token.endsWith("\\)")) {
      segments.push({ type: "inline", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("$") && token.endsWith("$")) {
      segments.push({ type: "inline", content: token.slice(1, -1).trim() });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: "text", content: input.slice(lastIndex) });
  }
  return segments;
}

export function MathText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const renderedSegments = useMemo(() => {
    return splitMathSegments(text).map((seg, idx) => {
      if (seg.type === "text") {
        return { key: idx, type: "text" as const, content: seg.content, html: "" };
      }
      try {
        const html = katex.renderToString(seg.content, {
          displayMode: seg.type === "display",
          throwOnError: false,
          strict: false,
          output: "htmlAndMathml",
        });
        return { key: idx, type: seg.type, content: seg.content, html };
      } catch {
        return { key: idx, type: "text" as const, content: seg.content, html: "" };
      }
    });
  }, [text]);

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {renderedSegments.map((seg) =>
        seg.type === "text" ? (
          <span key={seg.key}>{seg.content}</span>
        ) : seg.type === "display" ? (
          <span
            key={seg.key}
            className="my-2 block overflow-x-auto py-1"
            dangerouslySetInnerHTML={{ __html: seg.html }}
          />
        ) : (
          <span
            key={seg.key}
            className="inline-block align-baseline"
            dangerouslySetInnerHTML={{ __html: seg.html }}
          />
        )
      )}
    </span>
  );
}

export function QuestionDataVisual({
  data,
}: {
  data?: {
    headers?: string[];
    rows?: Array<Array<string | number>>;
    caption?: string;
  } | null;
}) {
  if (!data || !data.headers || !data.rows || data.rows.length === 0) {
    return null;
  }
  return (
    <div className="my-3 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
      {data.caption && (
        <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">{data.caption}</p>
      )}
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-700">
            {data.headers.map((h, idx) => (
              <th key={idx} className="px-2.5 py-1.5 font-semibold text-[#101B33] dark:text-white">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, rIdx) => (
            <tr key={rIdx} className="border-b border-slate-200/70 last:border-b-0 dark:border-slate-800">
              {row.map((cell, cIdx) => (
                <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 dark:text-slate-300">
                  {String(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
