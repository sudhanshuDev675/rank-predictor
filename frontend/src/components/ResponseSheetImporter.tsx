"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  FileText,
  Globe,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Target,
  UploadCloud,
  X,
} from "lucide-react";

import { TooltipInfo } from "@/components/TooltipInfo";
import { ApiError, predictFromResponseSheet } from "@/lib/api";
import { generateSampleResponseSheetCsv } from "@/lib/blueprintUtils";
import { getSubjectPalette, hexToRgba } from "@/lib/themeUtils";
import type {
  ExamBlueprintConfig,
  ResponseAnalysisSummary,
  ResponseSheetPredictionResponse,
} from "@/lib/types";

interface ResponseSheetImporterProps {
  blueprint: ExamBlueprintConfig;
  shiftId: string;
  categoryId: string;
  modelReady: boolean;
  subjectIndexMap: Record<string, number>;
  analysis: ResponseAnalysisSummary | null;
  normalizedMarks: number | null;
  onClearAnalysis: () => void;
  onResultApplied: (response: ResponseSheetPredictionResponse) => void;
}

const TEXT_FILE_EXT_RE = /\.(html?|csv|tsv|json|txt)$/i;

export function ResponseSheetImporter({
  blueprint,
  shiftId,
  categoryId,
  modelReady,
  subjectIndexMap,
  analysis,
  normalizedMarks,
  onClearAnalysis,
  onResultApplied,
}: ResponseSheetImporterProps) {
  const [responseUrl, setResponseUrl] = useState("");
  const [responseText, setResponseText] = useState("");
  const [filename, setFilename] = useState<string | null>(null);

  const [showSeparateKey, setShowSeparateKey] = useState(false);
  const [answerKeyUrl, setAnswerKeyUrl] = useState("");
  const [answerKeyText, setAnswerKeyText] = useState("");
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [showPreviewRows, setShowPreviewRows] = useState(false);

  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keyFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setResponseUrl("");
    setResponseText("");
    setFilename(null);
    setAnswerKeyUrl("");
    setAnswerKeyText("");
    setShowSeparateKey(false);
    setShowPasteBox(false);
    setShowPreviewRows(false);
    setErrorMsg(null);
  }, [blueprint.exam_id]);

  const readSelectedFile = async (file: File, isAnswerKey = false) => {
    setErrorMsg(null);
    if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
      setErrorMsg(
        "PDF binaries cannot be parsed directly. Open your official sheet in a browser, Save As HTML (.html), or export/paste CSV or TXT rows."
      );
      return;
    }
    if (file.type.startsWith("image/")) {
      setErrorMsg(
        "Image screenshots are not supported. Upload HTML, CSV, JSON, TXT, or paste your official response sheet link."
      );
      return;
    }
    if (!TEXT_FILE_EXT_RE.test(file.name) && file.size > 6_000_000) {
      setErrorMsg("File exceeds the 6 MB safety limit.");
      return;
    }

    try {
      const content = await file.text();
      if (content.trimStart().startsWith("%PDF-")) {
        setErrorMsg("PDF binary detected. Please provide an HTML, CSV, JSON, or TXT file.");
        return;
      }
      if (isAnswerKey) {
        setAnswerKeyText(content);
      } else {
        setResponseText(content);
        setFilename(file.name);
      }
    } catch {
      setErrorMsg(
        `Unable to read "${file.name}". Ensure it is a valid text-based HTML, CSV, JSON, or TXT file.`
      );
    }
  };

  const submitEvaluation = async (override?: { text?: string; file?: string; url?: string }) => {
    if (!modelReady) return;
    const textVal = (override?.text ?? responseText).trim();
    const urlVal = (override?.url ?? responseUrl).trim();
    const fileVal = override?.file ?? filename ?? undefined;

    if (!textVal && !urlVal) {
      setErrorMsg(
        "Drop a response sheet file, paste raw text rows, or enter an official response sheet URL."
      );
      return;
    }

    if (!textVal && urlVal) {
      try {
        const parsed = new URL(urlVal);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          setErrorMsg("URL must start with https:// or http://");
          return;
        }
      } catch {
        setErrorMsg("Enter a valid https:// response sheet link before calculating.");
        return;
      }
    }

    setParsing(true);
    setErrorMsg(null);
    try {
      const res = await predictFromResponseSheet(blueprint.exam_id, {
        response_text: textVal || undefined,
        response_url: !textVal ? urlVal || undefined : undefined,
        answer_key_text: answerKeyText.trim() || undefined,
        answer_key_url: !answerKeyText.trim() ? answerKeyUrl.trim() || undefined : undefined,
        filename: fileVal,
        shift_id: shiftId || undefined,
        category_id: categoryId || undefined,
      });
      onResultApplied(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.detail : "Could not parse response sheet or reach prediction API."
      );
    } finally {
      setParsing(false);
    }
  };

  const handleRunSample = async () => {
    const csv = generateSampleResponseSheetCsv(blueprint);
    const sampleName = `${blueprint.exam_id}_sample_response.csv`;
    setResponseText(csv);
    setFilename(sampleName);
    setResponseUrl("");
    setShowPasteBox(false);
    await submitEvaluation({ text: csv, file: sampleName, url: "" });
  };

  const hasPayload = Boolean(responseText.trim() || responseUrl.trim());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#101B33] text-white dark:bg-[#3478F6]">
            <UploadCloud className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-[#101B33] dark:text-white">
                Response Sheet &amp; Answer Key Auto-Calculator
              </h3>
              <TooltipInfo
                term="Response Sheet Parser"
                explanation="Supports official Digialm/NTA response HTML pages, CSV/TSV exports, JSON, and question-wise text rows. Negative marking rules (+correct / incorrect) are applied directly from the exam blueprint."
              />
            </div>
            <p className="text-xs text-[#5A677D] dark:text-slate-400">
              Auto-computes negative marking, section-wise accuracy &amp; shift-normalized marks.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={parsing || !modelReady}
          onClick={() => void handleRunSample()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478F6]/30 bg-[#3478F6]/8 px-3 py-1.5 text-xs font-bold text-[#3478F6] transition hover:bg-[#3478F6]/15 disabled:opacity-50 dark:border-[#4F8BFF]/40 dark:bg-[#4F8BFF]/15 dark:text-blue-300 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Try Sample {blueprint.short_name} Sheet
        </button>
      </div>

      {/* URL Input Bar */}
      <div>
        <label
          htmlFor="response-sheet-url"
          className="mb-1.5 block text-xs font-semibold text-[#202B3C] dark:text-slate-200"
        >
          Official Response Sheet / Answer Key Link
        </label>
        <div className="relative flex items-center">
          <Globe className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A677D] dark:text-slate-400" />
          <input
            id="response-sheet-url"
            type="url"
            value={responseUrl}
            onChange={(e) => {
              setResponseUrl(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="https://cdn3.digialm.com/... or official response link"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-16 text-xs font-medium text-[#101B33] placeholder:text-slate-400 focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white dark:focus:border-[#4F8BFF]"
          />
          {responseUrl ? (
            <button
              type="button"
              onClick={() => setResponseUrl("")}
              className="absolute right-2 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#5A677D] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {/* Drag & Drop File Zone */}
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) void readSelectedFile(dropped, false);
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-all ${
          dragging
            ? "border-[#3478F6] bg-[#3478F6]/8 dark:bg-[#4F8BFF]/15"
            : "border-slate-300 bg-[#F5F7FB]/80 hover:border-[#3478F6] hover:bg-white dark:border-slate-700 dark:bg-[#0B1221]/60 dark:hover:border-[#4F8BFF] dark:hover:bg-[#16233F]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".html,.htm,.csv,.tsv,.json,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void readSelectedFile(f, false);
            e.target.value = "";
          }}
        />

        {filename ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16A36A]/10 px-3 py-1 text-xs font-bold text-[#16A36A] ring-1 ring-[#16A36A]/30">
              <FileCheck2 className="h-3.5 w-3.5" />
              {filename}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFilename(null);
                setResponseText("");
              }}
              className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2.5 py-1 text-[11px] font-semibold text-[#202B3C] hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <X className="h-3 w-3" />
              Remove
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs font-bold text-[#101B33] dark:text-white">
              <UploadCloud className="h-4 w-4 text-[#3478F6]" />
              <span>Drag &amp; drop response sheet here, or click to upload</span>
            </div>
            <p className="mt-1 text-[11px] text-[#5A677D] dark:text-slate-400">
              Supports saved <code>.html</code>, <code>.csv</code>, <code>.json</code>, or{" "}
              <code>.txt</code> files (max 6 MB)
            </p>
          </>
        )}
      </div>

      {/* Optional Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setShowPasteBox((v) => !v)}
            className="inline-flex items-center gap-1.5 font-semibold text-[#5A677D] hover:text-[#3478F6] dark:text-slate-300 dark:hover:text-[#4F8BFF] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            {showPasteBox ? "Hide paste area" : "Paste raw rows"}
          </button>

          <button
            type="button"
            onClick={() => setShowSeparateKey((v) => !v)}
            className="inline-flex items-center gap-1.5 font-semibold text-[#5A677D] hover:text-[#3478F6] dark:text-slate-300 dark:hover:text-[#4F8BFF] cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {showSeparateKey ? "Hide separate key" : "+ Separate answer key"}
          </button>
        </div>

        {analysis ? (
          <button
            type="button"
            onClick={onClearAnalysis}
            className="font-semibold text-[#5A677D] hover:text-[#101B33] dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            Clear audit summary
          </button>
        ) : null}
      </div>

      {showPasteBox ? (
        <textarea
          rows={3}
          value={responseText}
          onChange={(e) => {
            setResponseText(e.target.value);
            setFilename(null);
          }}
          placeholder="Paste CSV/JSON/HTML or rows such as: Physics | Q1 | Chosen: A | Correct: A"
          className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-[11px] text-[#101B33] placeholder:text-slate-400 focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
        />
      ) : null}

      {showSeparateKey ? (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#F5F7FB] p-3.5 dark:border-slate-700 dark:bg-[#0B1221]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#101B33] dark:text-white">
              Separate Official Answer Key (Optional)
            </span>
            <button
              type="button"
              onClick={() => keyFileInputRef.current?.click()}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#202B3C] hover:bg-slate-50 dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200 cursor-pointer"
            >
              Upload Key File
            </button>
            <input
              ref={keyFileInputRef}
              type="file"
              accept=".html,.htm,.csv,.tsv,.json,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readSelectedFile(f, true);
                e.target.value = "";
              }}
            />
          </div>
          <input
            type="url"
            value={answerKeyUrl}
            onChange={(e) => setAnswerKeyUrl(e.target.value)}
            placeholder="Optional official answer key URL (https://...)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101B33] placeholder:text-slate-400 focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
          />
          <textarea
            rows={2}
            value={answerKeyText}
            onChange={(e) => setAnswerKeyText(e.target.value)}
            placeholder="Or paste key lines: Q1: A, Q2: C, Q3: DROP"
            className="w-full rounded-xl border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-[#101B33] placeholder:text-slate-400 focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
          />
        </div>
      ) : null}

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <button
        type="button"
        disabled={parsing || !hasPayload || !modelReady}
        onClick={() => void submitEvaluation()}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3478F6] px-4 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
      >
        {parsing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Parsing Sheet &amp; Computing Negative Marking...
          </>
        ) : (
          <>
            <Target className="h-4 w-4" />
            Auto-Calculate Score &amp; Rank
          </>
        )}
      </button>

      <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#16A36A] dark:text-emerald-400">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        <span>Zero-Login Privacy: Processed in memory without signup or OTP</span>
      </div>

      {/* Parsed Audit Breakdown */}
      {analysis ? (
        <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-[#F5F7FB]/80 p-4 dark:border-slate-700 dark:bg-[#0B1221]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#16A36A]" />
              <span className="text-xs font-extrabold text-[#101B33] dark:text-white">
                Scorecard Audit ({analysis.total_questions} Qs ·{" "}
                {analysis.detected_format.toUpperCase()})
              </span>
            </div>
            {normalizedMarks !== null ? (
              <span className="rounded-full bg-[#3478F6]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#3478F6] dark:bg-[#4F8BFF]/20 dark:text-blue-300 tabular-nums">
                Raw {analysis.raw_net_marks} → Normalized {normalizedMarks.toFixed(1)}
              </span>
            ) : null}
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
            <div className="rounded-xl border border-slate-200/80 bg-white px-2 py-2 dark:border-slate-800 dark:bg-[#111C33] tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-[#5A677D] dark:text-slate-400">
                Attempted
              </div>
              <div className="text-sm font-extrabold text-[#101B33] dark:text-white">
                {analysis.attempted}/{analysis.total_questions}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-2 py-2 dark:border-emerald-900/50 dark:bg-emerald-950/30 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-[#16A36A] dark:text-emerald-400">
                Correct
              </div>
              <div className="text-sm font-extrabold text-[#16A36A] dark:text-emerald-300">
                {analysis.correct} (+{analysis.positive_marks})
              </div>
            </div>
            <div className="rounded-xl border border-rose-200/70 bg-rose-50/70 px-2 py-2 dark:border-rose-900/50 dark:bg-rose-950/30 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-rose-700 dark:text-rose-400">
                Negative
              </div>
              <div className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                {analysis.incorrect} (-{analysis.negative_marks_deducted})
              </div>
            </div>
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-2 py-2 dark:border-amber-900/50 dark:bg-amber-950/30 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-400">
                Accuracy
              </div>
              <div className="text-sm font-extrabold text-amber-800 dark:text-amber-300">
                {analysis.overall_accuracy_pct.toFixed(1)}%
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-blue-200/70 bg-blue-50/80 px-2 py-2 sm:col-span-1 dark:border-blue-900/50 dark:bg-blue-950/30 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-[#3478F6] dark:text-blue-400">
                Net Score
              </div>
              <div className="text-sm font-extrabold text-[#101B33] dark:text-white">
                {analysis.raw_net_marks}
              </div>
            </div>
          </div>

          {/* Section Breakdown */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
              Section-Wise Accuracy &amp; Marking
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {analysis.section_breakdown.map((sec, idx) => {
                const palette = getSubjectPalette(subjectIndexMap[sec.subject_id] ?? idx);
                return (
                  <div
                    key={sec.subject_id}
                    className="rounded-xl border border-slate-200/90 bg-white p-2.5 dark:border-slate-800 dark:bg-[#111C33]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-[#101B33] dark:text-white">
                        {sec.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${palette.badgeBg} ${palette.badgeText}`}
                      >
                        {sec.accuracy_pct.toFixed(0)}% acc
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#5A677D] dark:text-slate-400 tabular-nums">
                      <span>
                        ✓{sec.correct} · ✕{sec.incorrect} · –{sec.unattempted}
                      </span>
                      <span className="font-mono font-bold text-[#101B33] dark:text-slate-200">
                        Net {sec.net_marks}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: hexToRgba(palette.hex, 0.16) }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(4, sec.accuracy_pct))}%`,
                          backgroundColor: palette.hex,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Question Audit Preview */}
          {analysis.question_preview.length > 0 ? (
            <div>
              <button
                type="button"
                onClick={() => setShowPreviewRows((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#3478F6] hover:underline dark:text-[#4F8BFF] cursor-pointer"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showPreviewRows ? "rotate-180" : ""}`}
                />
                {showPreviewRows ? "Hide" : "Inspect"} parsed questions (showing{" "}
                {analysis.question_preview.length} of {analysis.total_questions})
              </button>

              {showPreviewRows ? (
                <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 text-[11px] dark:border-slate-800 dark:bg-[#111C33]">
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {analysis.question_preview.map((row) => (
                      <div
                        key={row.question_id}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-[#F5F7FB] px-2.5 py-1.5 dark:border-slate-800 dark:bg-[#16233F] tabular-nums"
                      >
                        <span className="font-semibold text-[#101B33] dark:text-slate-200">
                          {row.question_id}: {row.chosen} / {row.correct}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            row.outcome === "correct" || row.outcome === "dropped"
                              ? "bg-emerald-100 text-[#16A36A] dark:bg-emerald-950/60 dark:text-emerald-300"
                              : row.outcome === "incorrect"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-slate-200 text-[#5A677D] dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {row.marks > 0 ? `+${row.marks}` : row.marks}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
