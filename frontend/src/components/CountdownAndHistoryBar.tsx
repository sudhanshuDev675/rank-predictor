"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Clock, History, RotateCcw, Trash2 } from "lucide-react";

import { formatRank } from "@/lib/blueprintUtils";
import {
  loadCountdownTargets,
  saveCountdownTarget,
  type ExamCountdownTarget,
  type PredictionHistoryItem,
} from "@/lib/historyStorage";

interface CountdownAndHistoryBarProps {
  examId: string;
  shortName: string;
  academicYear: number;
  history: PredictionHistoryItem[];
  onRestoreHistory: (item: PredictionHistoryItem) => void;
  onClearHistory: () => void;
}

export function CountdownAndHistoryBar({
  examId,
  shortName,
  academicYear,
  history,
  onRestoreHistory,
  onClearHistory,
}: CountdownAndHistoryBarProps) {
  const [targets, setTargets] = useState<Record<string, ExamCountdownTarget>>({});
  const [editingDate, setEditingDate] = useState(false);
  const [draftDate, setDraftDate] = useState("");
  const [draftLabel, setDraftLabel] = useState("Target Exam / Result Date");

  useEffect(() => {
    const loaded = loadCountdownTargets();
    setTargets(loaded);
    const active = loaded[examId];
    setDraftDate(active?.targetDate ?? "");
    setDraftLabel(active?.label ?? `${shortName} Target Date`);
    setEditingDate(false);
  }, [examId, shortName]);

  const activeTarget = targets[examId];
  let daysRemaining: number | null = null;
  if (activeTarget?.targetDate) {
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetTime = new Date(`${activeTarget.targetDate}T00:00:00`).getTime();
    if (Number.isFinite(targetTime)) {
      daysRemaining = Math.ceil((targetTime - todayMidnight) / (1000 * 60 * 60 * 24));
    }
  }

  const handleSaveTarget = () => {
    if (!draftDate) {
      setTargets(saveCountdownTarget(examId, null));
      setEditingDate(false);
      return;
    }
    setTargets(
      saveCountdownTarget(examId, {
        label: draftLabel.trim() || `${shortName} Target`,
        targetDate: draftDate,
      })
    );
    setEditingDate(false);
  };

  return (
    <div className="no-print grid gap-4 lg:grid-cols-12">
      {/* Personal Exam Countdown Widget */}
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111C33] lg:col-span-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#3478F6]/10 text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
              <CalendarClock className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-bold text-[#101B33] dark:text-white">
                {shortName} {academicYear} Target Countdown
              </div>
              <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                Track your exam day or scorecard release date locally
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditingDate((v) => !v)}
            className="rounded-lg border border-slate-200 bg-[#F5F7FB] px-2.5 py-1 text-[11px] font-semibold text-[#202B3C] hover:bg-slate-200/70 dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200 cursor-pointer"
          >
            {editingDate ? "Cancel" : activeTarget ? "Edit Date" : "Set Date"}
          </button>
        </div>

        {editingDate ? (
          <div className="mt-3 space-y-2 rounded-xl bg-[#F5F7FB] p-3 dark:bg-[#16233F]">
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="Milestone label"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
              />
              <input
                type="date"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              {activeTarget ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftDate("");
                    setTargets(saveCountdownTarget(examId, null));
                    setEditingDate(false);
                  }}
                  className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleSaveTarget}
                className="rounded-lg bg-[#3478F6] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#2563EB] cursor-pointer"
              >
                Save Countdown
              </button>
            </div>
          </div>
        ) : activeTarget && daysRemaining !== null ? (
          <div className="mt-3 flex items-center justify-between rounded-xl bg-[#101B33] px-3.5 py-2.5 text-white">
            <div>
              <div className="text-[11px] font-semibold text-slate-300">{activeTarget.label}</div>
              <div className="text-xs text-slate-400">{activeTarget.targetDate}</div>
            </div>
            <div className="text-right tabular-nums">
              <span className="font-display text-xl font-extrabold text-[#16A36A]">
                {daysRemaining > 0
                  ? `${daysRemaining}d`
                  : daysRemaining === 0
                  ? "Today"
                  : `${Math.abs(daysRemaining)}d ago`}
              </span>
              <div className="text-[10px] text-slate-300">
                {daysRemaining > 0 ? "remaining" : daysRemaining === 0 ? "scheduled" : "elapsed"}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-slate-200 bg-[#F5F7FB]/70 px-3 py-2 text-xs text-[#5A677D] dark:border-slate-700 dark:bg-[#16233F]/50 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Click &ldquo;Set Date&rdquo; to pin your personal {shortName} exam or result date.</span>
          </div>
        )}
      </div>

      {/* Local Prediction History */}
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111C33] lg:col-span-7">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-[#16A36A] dark:bg-emerald-950/50 dark:text-emerald-300">
              <History className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs font-bold text-[#101B33] dark:text-white">
                Recent Prediction History (Local Device Only)
              </div>
              <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                Stored strictly in your browser to compare score attempts
              </div>
            </div>
          </div>

          {history.length > 0 ? (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#5A677D] hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          ) : null}
        </div>

        {history.length > 0 ? (
          <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onRestoreHistory(item)}
                className="group min-w-[175px] shrink-0 rounded-xl border border-slate-200 bg-[#F5F7FB]/80 p-2.5 text-left transition hover:border-[#3478F6] hover:bg-white dark:border-slate-700 dark:bg-[#16233F] dark:hover:border-[#4F8BFF] cursor-pointer tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                    {item.short_name}
                  </span>
                  <RotateCcw className="h-3 w-3 text-[#5A677D] opacity-60 group-hover:opacity-100 dark:text-slate-400" />
                </div>
                <div className="mt-1 font-display text-sm font-extrabold text-[#101B33] dark:text-white">
                  #{formatRank(item.expected_air)}
                </div>
                <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                  {item.raw_marks}/{item.max_marks} · {item.predicted_percentile.toFixed(1)}%ile
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-[#F5F7FB]/70 px-3 py-2 text-xs text-[#5A677D] dark:border-slate-700 dark:bg-[#16233F]/50 dark:text-slate-400">
            Your recent calculations automatically appear here so you can switch and compare scores anytime.
          </div>
        )}
      </div>
    </div>
  );
}
