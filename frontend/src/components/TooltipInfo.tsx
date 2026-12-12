"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";

interface TooltipInfoProps {
  term: string;
  explanation: string;
  align?: "left" | "right" | "center";
  tone?: "light" | "onDark";
}

export function TooltipInfo({
  term,
  explanation,
  align = "center",
  tone = "light",
}: TooltipInfoProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const wrapperRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const positionClass =
    align === "left"
      ? "left-0"
      : align === "right"
      ? "right-0"
      : "left-1/2 -translate-x-1/2";

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`Explain ${term}`}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full transition cursor-pointer ${
          tone === "onDark"
            ? "text-white/75 hover:bg-white/15 hover:text-white"
            : "text-[#5A677D] hover:bg-slate-200/70 hover:text-[#101B33] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        }`}
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={`absolute bottom-full z-50 mb-2 w-64 max-w-[82vw] rounded-xl border border-slate-200 bg-[#101B33] p-3 text-left text-[11px] font-normal leading-relaxed text-slate-100 shadow-xl dark:border-slate-700 ${positionClass}`}
        >
          <span className="mb-1 block font-bold text-white">{term}</span>
          {explanation}
        </span>
      ) : null}
    </span>
  );
}
