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

import { ApiError, predictFromResponseSheet } from "@/lib/api";
import { generateSampleResponseSheetCsv } from "@/lib/blueprintUtils";
import { getExamGradient, getSubjectPalette, hexToRgba } from "@/lib/themeUtils";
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

  // Clear local inputs cleanly when switching exams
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
        "PDF binaries cannot be parsed directly. Open your official sheet in your browser and save as HTML (.html), or export/paste as CSV/TXT."
      );
      return;
    }
    if (file.type.startsWith("image/")) {
      setErrorMsg("Image screenshots are not supported. Upload HTML, CSV, JSON, TXT, or paste the official URL.");
      return;
    }
    if (!TEXT_FILE_EXT_RE.test(file.name) && file.size > 6_000_000) {
      setErrorMsg("File exceeds 6 MB limit.");
      return;
    }

    try {
      const content = await file.text();
      if (content.trimStart().startsWith("%PDF-")) {
        setErrorMsg("PDF binary detected. Please use an HTML, CSV, JSON, or TXT export.");
        return;
      }
      if (isAnswerKey) {
        setAnswerKeyText(content);
      } else {
        setResponseText(content);
        setFilename(file.name);
      }
    } catch {
      setErrorMsg(`Unable to read "${file.name}". Ensure it is a valid text-based HTML, CSV, JSON, or TXT file.`);
    }
  };

  const submitEvaluation = async (override?: { text?: string; file?: string; url?: string }) => {
    if (!modelReady) return;
    const textVal = (override?.text ?? responseText).trim();
    const urlVal = (override?.url ?? responseUrl).trim();
    const fileVal = override?.file ?? filename ?? undefined;

    if (!textVal && !urlVal) {
      setErrorMsg("Drop a response sheet file, paste raw text, or enter an official response sheet URL.");
      return;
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
        err instanceof ApiError ? err.detail : "Could not parse response sheet or connect to API."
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

  const accent = blueprint.theme_accent || "#4f46e5";
  const hasPayload = Boolean(responseText.trim() || responseUrl.trim());

  return (
    <div
      style={{
        borderColor: hexToRgba(accent, 0.25),
        background: `linear-gradient(135deg, ${hexToRgba(accent, 0.05)} 0%, #ffffff 55%, rgba(238,242,255,0.55) 100%)`,
      }}
      className="mb-6 rounded-2xl border p-4 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-xs"
            style={{ background: getExamGradient(accent) }}
          >
            <UploadCloud className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Response Sheet &amp; Answer Key Auto-Calculator
            </h3>
            <p className="text-[11px] text-slate-500">
              Drop a file or paste an official link to compute negative marking, section accuracy &amp; normalized score
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={parsing || !modelReady}
          onClick={() => void handleRunSample()}
          className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-[11px] font-bold text-indigo-700 shadow-2xs transition hover:bg-indigo-50 disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="h-3 w-3" />
          Try Sample {blueprint.short_name} Sheet
        </button>
      </div>

      {/* URL Input Bar */}
      <div className="mt-3.5">
        <label htmlFor="response-sheet-url" className="sr-only">
          Official Response Sheet or Answer Key URL
        </label>
        <div className="relative flex items-center">
          <Globe className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
          <input
            id="response-sheet-url"
            type="url"
            value={responseUrl}
            onChange={(e) => {
              setResponseUrl(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="Paste official response sheet URL (e.g. Digialm / CDN / answer key link)"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-20 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
          />
          {responseUrl ? (
            <button
              type="button"
              onClick={() => setResponseUrl("")}
              className="absolute right-2 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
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
        style={
          dragging
            ? {
                borderColor: accent,
                backgroundColor: hexToRgba(accent, 0.08),
              }
            : undefined
        }
        className={`mt-2.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-4 text-center transition-all ${
          dragging
            ? "scale-[1.01]"
            : "border-slate-300/90 bg-white/80 hover:border-indigo-300 hover:bg-white"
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
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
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
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
            >
              <X className="h-3 w-3" />
              Remove
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <UploadCloud className="h-4 w-4 text-indigo-600" />
              <span>Drag &amp; drop your response sheet file here, or click to browse</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Supports Digialm/NTA <code>.html</code>, <code>.csv</code>, <code>.json</code>, or{" "}
              <code>.txt</code> answer files
            </p>
          </>
        )}
      </div>

      {/* Secondary Action Toggles (Paste Text / Separate Key) */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowPasteBox((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-indigo-700 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            {showPasteBox ? "Hide raw paste box" : "Paste text / answer rows"}
          </button>

          <button
            type="button"
            onClick={() => setShowSeparateKey((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-indigo-700 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {showSeparateKey ? "Hide separate answer key" : "+ Add separate official key"}
          </button>
        </div>

        {analysis ? (
          <button
            type="button"
            onClick={onClearAnalysis}
            className="font-semibold text-slate-400 hover:text-slate-700 cursor-pointer"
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
          placeholder="Paste CSV/JSON/HTML or lines like: Physics | Q1 | Chosen: A | Correct: A"
          className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
        />
      ) : null}

      {showSeparateKey ? (
        <div className="mt-2.5 space-y-2 rounded-xl border border-indigo-100 bg-white/90 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              Separate Official Answer Key (optional)
            </span>
            <button
              type="button"
              onClick={() => keyFileInputRef.current?.click()}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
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
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
          />
          <textarea
            rows={2}
            value={answerKeyText}
            onChange={(e) => setAnswerKeyText(e.target.value)}
            placeholder="Or paste key lines: Q1: A, Q2: C, Q3: DROP"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 p-2 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
          />
        </div>
      ) : null}

      {errorMsg ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <button
        type="button"
        disabled={parsing || !hasPayload || !modelReady}
        onClick={() => void submitEvaluation()}
        style={{ background: getExamGradient(accent) }}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
      >
        {parsing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Parsing Sheet &amp; Calculating Score...
          </>
        ) : (
          <>
            <Target className="h-3.5 w-3.5" />
            Auto-Calculate Negative Marking &amp; Rank
          </>
        )}
      </button>

      <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        <span>Zero-Login Guarantee: No Signup, OTP, or Phone Number Required</span>
      </div>

      {/* Parsed Audit Breakdown */}
      {analysis ? (
        <div className="mt-4 space-y-3 rounded-2xl border border-indigo-100 bg-white p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span className="text-xs font-extrabold text-slate-900">
                Scorecard Audit ({analysis.total_questions} Qs · {analysis.detected_format.toUpperCase()})
              </span>
            </div>
            {normalizedMarks !== null ? (
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 tabular-nums">
                Raw {analysis.raw_net_marks} → Normalized {normalizedMarks.toFixed(1)}
              </span>
            ) : null}
          </div>

          {/* Attempt / Negative Marking KPI Strip */}
          <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
            <div className="rounded-xl bg-slate-50 px-2 py-2 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Attempted</div>
              <div className="text-sm font-extrabold text-slate-900">
                {analysis.attempted}/{analysis.total_questions}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 px-2 py-2 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-emerald-700">Correct</div>
              <div className="text-sm font-extrabold text-emerald-700">
                {analysis.correct} (+{analysis.positive_marks})
              </div>
            </div>
            <div className="rounded-xl bg-rose-50 px-2 py-2 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-rose-700">Negative</div>
              <div className="text-sm font-extrabold text-rose-700">
                {analysis.incorrect} (-{analysis.negative_marks_deducted})
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 px-2 py-2 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-amber-800">Accuracy</div>
              <div className="text-sm font-extrabold text-amber-800">
                {analysis.overall_accuracy_pct.toFixed(1)}%
              </div>
            </div>
            <div className="col-span-2 rounded-xl bg-indigo-50 px-2 py-2 sm:col-span-1 tabular-nums">
              <div className="text-[10px] font-semibold uppercase text-indigo-700">Net Score</div>
              <div className="text-sm font-extrabold text-indigo-800">
                {analysis.raw_net_marks}
              </div>
            </div>
          </div>

          {/* Section-Wise Accuracy Breakdown */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Section-Wise Accuracy &amp; Marking
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {analysis.section_breakdown.map((sec, idx) => {
                const palette = getSubjectPalette(subjectIndexMap[sec.subject_id] ?? idx);
                return (
                  <div
                    key={sec.subject_id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-slate-900">{sec.label}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${palette.badgeBg} ${palette.badgeText}`}
                      >
                        {sec.accuracy_pct.toFixed(0)}% acc
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                      <span>
                        ✓{sec.correct} · ✕{sec.incorrect} · –{sec.unattempted}
                      </span>
                      <span className="font-mono font-bold text-slate-800">Net {sec.net_marks}</span>
                    </div>
                    <div
                      className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: hexToRgba(palette.hex, 0.16) }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(4, sec.accuracy_pct))}%`, backgroundColor: palette.hex }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Question Preview */}
          {analysis.question_preview.length > 0 ? (
            <div>
              <button
                type="button"
                onClick={() => setShowPreviewRows((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showPreviewRows ? "rotate-180" : ""}`}
                />
                {showPreviewRows ? "Hide" : "Inspect"} parsed questions (showing{" "}
                {analysis.question_preview.length} of {analysis.total_questions})
              </button>

              {showPreviewRows ? (
                <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 text-[11px]">
                  <div className="grid gap-1 sm:grid-cols-2">
                    {analysis.question_preview.map((row) => (
                      <div
                        key={row.question_id}
                        className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1 ring-1 ring-slate-200/70 tabular-nums"
                      >
                        <span className="font-semibold text-slate-800">
                          {row.question_id}: {row.chosen} / {row.correct}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            row.outcome === "correct" || row.outcome === "dropped"
                              ? "bg-emerald-50 text-emerald-700"
                              : row.outcome === "incorrect"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-100 text-slate-500"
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
