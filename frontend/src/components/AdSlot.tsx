"use client";

import { useEffect, useRef } from "react";

import { ADSENSE_CLIENT } from "@/lib/site";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdSlotProps {
  slot: string;
  format?: "auto" | "horizontal" | "rectangle";
  className?: string;
}

/**
 * Renders a responsive Google AdSense unit when both NEXT_PUBLIC_ADSENSE_CLIENT
 * and a valid ad slot ID are configured; renders nothing otherwise.
 */
export function AdSlot({ slot, format = "auto", className = "" }: AdSlotProps) {
  const pushedRef = useRef(false);
  const enabled = Boolean(ADSENSE_CLIENT && slot);

  useEffect(() => {
    if (!enabled || pushedRef.current) return;
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignore AdSense initialization errors when blocked by client extensions.
    }
  }, [enabled, slot]);

  if (!enabled) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      className={`no-print my-6 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-[#111C33] ${className}`}
    >
      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#5A677D] dark:text-slate-400">
        Sponsored
      </div>
      <div className="min-h-[100px]">
        <ins
          className="adsbygoogle block"
          style={{ display: "block" }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={slot}
          data-ad-format={format}
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
