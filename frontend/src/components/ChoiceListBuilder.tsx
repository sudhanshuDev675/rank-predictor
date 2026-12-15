"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  FileSpreadsheet,
  ListOrdered,
  Printer,
  Sparkles,
  Trash2,
} from "lucide-react";

import type { ChoiceListEntry } from "@/lib/types";

interface ChoiceListBuilderProps {
  choices: ChoiceListEntry[];
  onChange: (next: ChoiceListEntry[]) => void;
  availableBranches: string[];
  availableStates: { state: string; state_code: string | null }[];
  availableCollegeTypes: string[];
}

export function ChoiceListBuilder({
  choices,
  onChange,
  availableBranches,
  availableStates,
  availableCollegeTypes,
}: ChoiceListBuilderProps) {
  const [priorityMode, setPriorityMode] = useState<"manual" | "branch" | "college">("branch");
  const [preferredBranchGroup, setPreferredBranchGroup] = useState<string>("");
  const [preferredState, setPreferredState] = useState<string>("");
  const [preferredType, setPreferredType] = useState<string>("");
  const [feeCapInr, setFeeCapInr] = useState<string>("");

  const moveChoice = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= choices.length) return;
    const copy = [...choices];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    onChange(copy);
  };

  const removeChoice = (key: string) => {
    onChange(choices.filter((c) => c.key !== key));
  };

  /**
   * Optional helper sort based ONLY on the student's stated branch/college/location/fee/type
   * priorities and historical prestige/selectivity — NEVER forces less-preferred Safe choices
   * ahead of more-preferred Ambitious choices.
   */
  const applyPreferenceSort = () => {
    if (priorityMode === "manual" || choices.length <= 1) return;
    const cap = Number(feeCapInr) > 0 ? Number(feeCapInr) : null;

    const preferencePenalty = (c: ChoiceListEntry): number => {
      let score = 0;
      if (preferredBranchGroup && c.branch_group !== preferredBranchGroup) score += 100;
      if (preferredType && c.college_type.toUpperCase() !== preferredType.toUpperCase()) score += 40;
      if (preferredState && c.state !== preferredState) score += 25;
      if (cap !== null && c.annual_tuition_fee_inr !== null && c.annual_tuition_fee_inr > cap) score += 50;
      return score;
    };

    const sorted = [...choices].sort((a, b) => {
      const pa = preferencePenalty(a);
      const pb = preferencePenalty(b);
      if (pa !== pb) return pa - pb;

      if (priorityMode === "branch") {
        const ba = a.branch_group === preferredBranchGroup ? 0 : 1;
        const bb = b.branch_group === preferredBranchGroup ? 0 : 1;
        if (ba !== bb) return ba - bb;
        // Order more selective (lower closing rank) programmes higher within matching preference
        return a.closing_rank - b.closing_rank;
      }

      // "college" priority: use verified NIRF rank first, then programme selectivity (closing rank)
      const na = a.nirf_rank ?? 9999;
      const nb = b.nirf_rank ?? 9999;
      if (na !== nb) return na - nb;
      return a.closing_rank - b.closing_rank;
    });

    onChange(sorted);
  };

  const downloadCsv = () => {
    const headers = [
      "Preference No",
      "College Name",
      "Type",
      "City",
      "State",
      "Course / Branch",
      "Authority",
      "Quota",
      "Category",
      "Seat Pool",
      "Year",
      "Round",
      "Historical Opening Rank",
      "Historical Closing Rank",
      "Likelihood Label",
      "Annual Tuition Fee (INR)",
      "NIRF Rank",
      "Data Source URL",
    ];
    const escapeCsv = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return `"${s.replaceAll('"', '""')}"`;
    };
    const lines = [
      headers.map(escapeCsv).join(","),
      ...choices.map((c, idx) =>
        [
          idx + 1,
          c.college_name,
          c.college_type,
          c.city,
          c.state,
          c.course_or_branch,
          c.authority,
          c.quota,
          c.category,
          c.seat_pool,
          c.counselling_year,
          c.counselling_round,
          c.opening_rank,
          c.closing_rank,
          c.likelihood,
          c.annual_tuition_fee_inr ?? "Data unavailable",
          c.nirf_rank ?? "Data unavailable",
          c.source_url,
        ]
          .map(escapeCsv)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "examrankpredictor-choice-list.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#3478F6]/10 text-[#3478F6]">
              <ListOrdered className="h-4 w-4" />
            </span>
            <h3 className="text-base font-bold text-[#101B33] dark:text-white">
              Counselling Choice Filling Planner ({choices.length})
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
            Organize choices in your genuine preference order. Keep aspirational choices above backup options if that reflects your true preference.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={choices.length === 0}
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#101B33] hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A36A]" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={choices.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e2d4d] disabled:opacity-45 dark:bg-[#3478F6] dark:hover:bg-[#2563EB]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Explicit Planning Tool Disclaimer */}
      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          <strong>Planning Tool Only:</strong> This choice list is strictly for personal preparation and is not an official JoSAA, CSAB, MCC, or state counselling portal submission. You must submit and lock choices directly on the official counselling website.
        </span>
      </div>

      {/* Preference Helper Controls */}
      <div className="no-print mt-4 grid gap-3 rounded-xl border border-slate-200 bg-[#F5F7FB] p-3.5 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-[#0B1221]">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
            Branch vs College Priority
          </label>
          <select
            value={priorityMode}
            onChange={(e) => setPriorityMode(e.target.value as "manual" | "branch" | "college")}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="branch">Branch Priority</option>
            <option value="college">College Rank / Brand Priority</option>
            <option value="manual">Manual Only</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
            Preferred Branch
          </label>
          <select
            value={preferredBranchGroup}
            onChange={(e) => setPreferredBranchGroup(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">Any Branch</option>
            {availableBranches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
            Preferred State / Location
          </label>
          <select
            value={preferredState}
            onChange={(e) => setPreferredState(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">Any Location</option>
            {availableStates.map((s) => (
              <option key={s.state} value={s.state}>
                {s.state}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
            Institute Type &amp; Fee Budget
          </label>
          <div className="mt-1 flex gap-1.5">
            <select
              value={preferredType}
              onChange={(e) => setPreferredType(e.target.value)}
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">Any Type</option>
              {availableCollegeTypes.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              step={25000}
              placeholder="Max ₹/yr"
              value={feeCapInr}
              onChange={(e) => setFeeCapInr(e.target.value)}
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            disabled={choices.length <= 1 || priorityMode === "manual"}
            onClick={applyPreferenceSort}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#3478F6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Reorder by Preferences
          </button>
        </div>
      </div>

      {/* Ordered List */}
      {choices.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-[#5A677D] dark:border-slate-700 dark:text-slate-400">
          <Download className="mx-auto mb-2 h-5 w-5 text-slate-400" />
          Click <strong>&ldquo;+ Choice List&rdquo;</strong> on any predicted college card below to start building your preference sheet.
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {choices.map((c, idx) => (
            <div
              key={c.key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#0B1221]/60"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#101B33] font-mono text-xs font-bold text-white dark:bg-[#3478F6]">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="truncate font-bold text-[#101B33] dark:text-white">
                    {c.college_name}
                  </div>
                  <div className="truncate text-[11px] text-[#5A677D] dark:text-slate-400">
                    {c.course_or_branch} • {c.authority} ({c.quota}) • Closing #{c.closing_rank.toLocaleString("en-IN")} ({c.counselling_year})
                  </div>
                </div>
              </div>

              <div className="no-print flex items-center gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    c.likelihood === "Safe"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : c.likelihood === "Moderate"
                      ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      : c.likelihood === "Ambitious"
                      ? "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {c.likelihood}
                </span>

                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveChoice(idx, -1)}
                  aria-label="Move preference up"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === choices.length - 1}
                  onClick={() => moveChoice(idx, 1)}
                  aria-label="Move preference down"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeChoice(c.key)}
                  aria-label="Remove choice"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
