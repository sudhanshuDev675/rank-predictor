"use client";

import { BarChart3, ExternalLink, TrendingDown, TrendingUp } from "lucide-react";

import type { CollegePredictionItem } from "@/lib/types";

interface CollegeCutoffChartProps {
  item: CollegePredictionItem;
}

export function CollegeCutoffChart({ item }: CollegeCutoffChartProps) {
  const history = [...item.previous_year_cutoffs].sort((a, b) => a.year - b.year);
  const allRanks = history.flatMap((h) => [h.opening_rank, h.closing_rank]);
  allRanks.push(item.opening_rank, item.closing_rank, item.user_applicable_rank);
  const maxRank = Math.max(...allRanks, 100);

  const firstYear = history[0];
  const lastYear = history[history.length - 1];
  const closingDelta =
    history.length >= 2 ? lastYear.closing_rank - firstYear.closing_rank : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-[#F5F7FB] p-4 dark:border-slate-700/80 dark:bg-[#0B1221]/90">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3478F6] dark:text-[#4F8BFF]">
            <BarChart3 className="h-3.5 w-3.5" />
            Historical Opening &amp; Closing Rank Trend
          </div>
          <p className="mt-0.5 text-xs text-[#5A677D] dark:text-slate-400">
            {item.counselling_authority} • {item.quota} • {item.category} • {item.seat_pool} ({item.rank_type} Rank)
          </p>
        </div>

        {closingDelta !== null ? (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              closingDelta >= 0
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
            }`}
          >
            {closingDelta >= 0 ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {closingDelta >= 0
              ? `Cutoff relaxed by ${closingDelta.toLocaleString("en-IN")} ranks (${firstYear.year}→${lastYear.year})`
              : `Cutoff tightened by ${Math.abs(closingDelta).toLocaleString("en-IN")} ranks (${firstYear.year}→${lastYear.year})`}
          </span>
        ) : null}
      </div>

      {/* User Rank vs Reference Span */}
      <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111C33]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#101B33] dark:text-slate-100">
            Your Applicable Rank ({item.rank_type}):{" "}
            <span className="font-mono font-bold text-[#3478F6] dark:text-[#4F8BFF]">
              #{item.user_applicable_rank.toLocaleString("en-IN")}
            </span>
          </span>
          <span className="text-[#5A677D] dark:text-slate-400">
            {item.counselling_year} Round {item.counselling_round}: #
            {item.opening_rank.toLocaleString("en-IN")} – #{item.closing_rank.toLocaleString("en-IN")}
          </span>
        </div>

        <div className="mt-2.5 space-y-2">
          {(history.length > 0
            ? history
            : [
                {
                  year: item.counselling_year,
                  opening_rank: item.opening_rank,
                  closing_rank: item.closing_rank,
                },
              ]
          ).map((pt) => {
            const leftPct = Math.min(96, Math.max(0, (pt.opening_rank / maxRank) * 100));
            const rightPct = Math.min(100, Math.max(leftPct + 1.5, (pt.closing_rank / maxRank) * 100));
            const userPct = Math.min(99, Math.max(1, (item.user_applicable_rank / maxRank) * 100));
            const within = item.user_applicable_rank <= pt.closing_rank;

            return (
              <div
                key={`${pt.year}-${pt.round_number ?? "f"}-${pt.authority_code ?? ""}`}
                className="grid grid-cols-12 items-center gap-2 text-xs"
              >
                <div className="col-span-3 font-mono font-bold text-[#101B33] dark:text-slate-200 sm:col-span-2">
                  <span>{pt.year}</span>
                  {pt.round_number ? (
                    <span className="ml-1 text-[10px] font-medium text-[#5A677D] dark:text-slate-400">
                      R{pt.round_number}
                    </span>
                  ) : null}
                </div>
                <div className="col-span-5 sm:col-span-7">
                  <div className="relative h-4 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    {/* Opening to Closing span */}
                    <div
                      className={`absolute top-0.5 bottom-0.5 rounded-full ${
                        within
                          ? "bg-emerald-500/35 ring-1 ring-emerald-500/60"
                          : "bg-[#3478F6]/25 ring-1 ring-[#3478F6]/50"
                      }`}
                      style={{
                        left: `${leftPct}%`,
                        width: `${Math.max(2, rightPct - leftPct)}%`,
                      }}
                    />
                    {/* User rank marker */}
                    <div
                      title={`Your rank #${item.user_applicable_rank.toLocaleString("en-IN")}`}
                      className="absolute top-0 bottom-0 w-0.5 bg-[#101B33] dark:bg-white"
                      style={{ left: `${userPct}%` }}
                    />
                  </div>
                </div>
                <div className="col-span-4 sm:col-span-3 text-right font-mono text-[11px] text-[#5A677D] dark:text-slate-300">
                  #{pt.opening_rank.toLocaleString("en-IN")} – #{pt.closing_rank.toLocaleString("en-IN")}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-[#5A677D] dark:border-slate-800 dark:text-slate-400">
          <span>Vertical marker indicates your rank relative to historical Opening → Closing span.</span>
          <a
            href={item.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#3478F6] hover:underline dark:text-[#4F8BFF]"
          >
            Official Source <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
