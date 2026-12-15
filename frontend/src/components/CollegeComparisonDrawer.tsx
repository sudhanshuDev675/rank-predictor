"use client";

import { useEffect, useState } from "react";
import { Building2, ExternalLink, Loader2, Scale, Trash2, X } from "lucide-react";

import { compareCollegesApi } from "@/lib/collegeApi";
import type { CollegePredictionItem, ExamCollegeCode } from "@/lib/types";

interface CollegeComparisonDrawerProps {
  examinationCode: ExamCollegeCode;
  shortlisted: CollegePredictionItem[];
  onRemove: (ocrId: number) => void;
  onClear: () => void;
}

function formatInr(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Data unavailable";
  return `₹${val.toLocaleString("en-IN")}`;
}

export function CollegeComparisonDrawer({
  examinationCode,
  shortlisted,
  onRemove,
  onClear,
}: CollegeComparisonDrawerProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [enriched, setEnriched] = useState<
    Awaited<ReturnType<typeof compareCollegesApi>>["items"] | null
  >(null);

  useEffect(() => {
    if (!open || shortlisted.length === 0) return;
    let cancelled = false;
    setLoading(true);
    setDetailError(null);
    compareCollegesApi({
      examination_code: examinationCode,
      items: shortlisted.map((s) => ({
        institution_id: s.institution_id,
        programme_id: s.programme_id,
      })),
      category: shortlisted[0]?.category || "OPEN",
    })
      .then((res) => {
        if (!cancelled) setEnriched(res.items);
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailError(err instanceof Error ? err.message : "Failed to load comparison details.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, examinationCode, shortlisted]);

  if (shortlisted.length === 0) return null;

  return (
    <>
      {/* Floating / Sticky Compare Bar */}
      <div className="no-print sticky bottom-4 z-30 mx-auto max-w-4xl rounded-2xl border border-[#3478F6]/30 bg-white/95 p-3 shadow-lg backdrop-blur dark:border-[#3478F6]/40 dark:bg-[#111C33]/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#3478F6]/10 text-[#3478F6]">
              <Scale className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-bold text-[#101B33] dark:text-white">
                {shortlisted.length} / 4 Institutions Shortlisted for Comparison
              </div>
              <div className="max-w-lg truncate text-[11px] text-[#5A677D] dark:text-slate-400">
                {shortlisted.map((s) => s.college_name).join(" • ")}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClear}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#5A677D] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded-xl bg-[#3478F6] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#2563EB]"
            >
              Compare Side-by-Side
            </button>
          </div>
        </div>
      </div>

      {/* Comparison Modal */}
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6">
          <div className="max-h-[90vh] w-full max-w-6xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#111C33]">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#3478F6]" />
                <h2 className="text-lg font-bold text-[#101B33] dark:text-white">
                  Side-by-Side College Comparison ({shortlisted.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close comparison"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[#5A677D] dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#3478F6]" />
                Loading verified institution metadata &amp; multi-year cutoffs...
              </div>
            ) : detailError ? (
              <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                {detailError}
              </p>
            ) : null}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="w-44 py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">
                      Attribute
                    </th>
                    {shortlisted.map((s) => (
                      <th key={s.ocr_id} className="min-w-[180px] px-3 py-2.5 align-top">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-[#101B33] dark:text-white">
                              {s.college_name}
                            </div>
                            <div className="mt-0.5 font-normal text-[#5A677D] dark:text-slate-400">
                              {s.course_or_branch}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemove(s.ocr_id)}
                            aria-label={`Remove ${s.college_name}`}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Likelihood</td>
                    {shortlisted.map((s) => (
                      <td key={s.ocr_id} className="px-3 py-2.5 font-bold">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            s.likelihood === "Safe"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : s.likelihood === "Moderate"
                              ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : s.likelihood === "Ambitious"
                              ? "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {s.likelihood}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Institute Type &amp; Location</td>
                    {shortlisted.map((s) => (
                      <td key={s.ocr_id} className="px-3 py-2.5 text-[#202B3C] dark:text-slate-200">
                        {s.college_type} • {s.city}, {s.state}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Counselling / Quota / Pool</td>
                    {shortlisted.map((s) => (
                      <td key={s.ocr_id} className="px-3 py-2.5 text-[#202B3C] dark:text-slate-200">
                        {s.counselling_authority} • {s.quota} • {s.category} • {s.seat_pool}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Latest Cutoff (OR – CR)</td>
                    {shortlisted.map((s) => (
                      <td key={s.ocr_id} className="px-3 py-2.5 font-mono font-semibold text-[#101B33] dark:text-white">
                        #{s.opening_rank.toLocaleString("en-IN")} – #{s.closing_rank.toLocaleString("en-IN")}
                        <div className="font-sans text-[10px] font-normal text-[#5A677D] dark:text-slate-400">
                          {s.counselling_year} Round {s.counselling_round} ({s.rank_type})
                        </div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Previous Year Cutoffs</td>
                    {shortlisted.map((s) => (
                      <td key={s.ocr_id} className="px-3 py-2.5 text-[#202B3C] dark:text-slate-300">
                        {s.previous_year_cutoffs.length > 0 ? (
                          <ul className="space-y-0.5 font-mono text-[11px]">
                            {s.previous_year_cutoffs.slice(0, 4).map((h) => (
                              <li key={h.year}>
                                {h.year}: #{h.closing_rank.toLocaleString("en-IN")}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          "Data unavailable"
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Verified Annual Tuition Fee</td>
                    {shortlisted.map((s, idx) => {
                      const fee = enriched?.[idx]?.fees?.annual_tuition_fee_inr ?? s.annual_tuition_fee_inr;
                      return (
                        <td key={s.ocr_id} className="px-3 py-2.5 font-medium text-[#202B3C] dark:text-slate-200">
                          {formatInr(fee)}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">NIRF Ranking</td>
                    {shortlisted.map((s) => (
                      <td key={s.ocr_id} className="px-3 py-2.5 text-[#202B3C] dark:text-slate-200">
                        {s.nirf_rank
                          ? `#${s.nirf_rank} (${s.nirf_category || "NIRF"} ${s.nirf_year || ""})`
                          : "Data unavailable"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Verified Median Placement</td>
                    {shortlisted.map((s, idx) => {
                      const pl = enriched?.[idx]?.placement;
                      const sal = pl?.median_salary_inr ?? s.median_salary_inr;
                      const yr = pl?.academic_year ?? s.placement_year;
                      return (
                        <td key={s.ocr_id} className="px-3 py-2.5 text-[#202B3C] dark:text-slate-200">
                          {sal ? `${formatInr(sal)} (${yr || "NIRF"})` : "Data unavailable"}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-semibold text-[#5A677D] dark:text-slate-400">Official Website &amp; Source</td>
                    {shortlisted.map((s) => (
                      <td key={s.ocr_id} className="px-3 py-2.5 space-y-1">
                        {s.official_website ? (
                          <a
                            href={s.official_website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#3478F6] hover:underline"
                          >
                            Website <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-[#5A677D]">Website unavailable</span>
                        )}
                        <div>
                          <a
                            href={s.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#5A677D] hover:underline dark:text-slate-400"
                          >
                            Cutoff Data Source <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
