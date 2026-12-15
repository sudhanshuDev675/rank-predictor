"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  Eye,
  Loader2,
  RotateCcw,
  Search,
  Upload,
} from "lucide-react";

import { ApiError } from "@/lib/api";
import {
  adminListDatasetVersions,
  adminListInstitutions,
  adminListRounds,
  adminPreviewDatasetVersion,
  adminPublishDatasetVersion,
  adminRollbackDatasetVersion,
  adminUpdateInstitution,
  adminUploadDataset,
  adminUpsertInstitutionFee,
  adminUpsertRound,
} from "@/lib/collegeApi";
import type { DatasetVersionSummary, ExamCollegeCode } from "@/lib/types";

interface AdminDatasetManagerProps {
  isAdmin: boolean;
}

export function AdminDatasetManager({ isAdmin }: AdminDatasetManagerProps) {
  const [subTab, setSubTab] = useState<"datasets" | "institutions" | "rounds">("datasets");
  const [versions, setVersions] = useState<DatasetVersionSummary[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Upload form
  const [file, setFile] = useState<File | null>(null);
  const [examCode, setExamCode] = useState<ExamCollegeCode>("neet_ug");
  const [authorityCode, setAuthorityCode] = useState<"JOSAA" | "CSAB" | "MCC" | "STATE_MEDICAL">("STATE_MEDICAL");
  const [year, setYear] = useState<string>("2026");
  const [roundNo, setRoundNo] = useState<string>("1");
  const [sourceName, setSourceName] = useState<string>("");
  const [sourceUrl, setSourceUrl] = useState<string>("");
  const [pubDate, setPubDate] = useState<string>("");
  const [isFinalRound, setIsFinalRound] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);

  // Preview / verification drawer
  const [previewData, setPreviewData] = useState<Awaited<
    ReturnType<typeof adminPreviewDatasetVersion>
  > | null>(null);
  const [busyVersionId, setBusyVersionId] = useState<number | null>(null);

  // Institutions manager
  const [instQuery, setInstQuery] = useState("");
  const [institutions, setInstitutions] = useState<
    Awaited<ReturnType<typeof adminListInstitutions>>["items"]
  >([]);
  const [editingInstId, setEditingInstId] = useState<number | null>(null);
  const [instWebsite, setInstWebsite] = useState("");
  const [instNirfRank, setInstNirfRank] = useState("");
  const [instFeeInr, setInstFeeInr] = useState("");
  const [instFeeSource, setInstFeeSource] = useState("https://josaa.nic.in/");

  // Rounds manager
  const [rounds, setRounds] = useState<
    Awaited<ReturnType<typeof adminListRounds>>["rounds"]
  >([]);
  const [newRoundAuth, setNewRoundAuth] = useState("MCC");
  const [newRoundYear, setNewRoundYear] = useState("2026");
  const [newRoundNo, setNewRoundNo] = useState("4");
  const [newRoundLabel, setNewRoundLabel] = useState("Stray Vacancy Round");
  const [newRoundFinal, setNewRoundFinal] = useState(true);

  const loadVersions = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingVersions(true);
    try {
      const list = await adminListDatasetVersions();
      setVersions(list);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Failed to load dataset versions.",
      });
    } finally {
      setLoadingVersions(false);
    }
  }, [isAdmin]);

  const loadInstitutions = useCallback(
    async (query = "") => {
      if (!isAdmin) return;
      try {
        const res = await adminListInstitutions({ q: query });
        setInstitutions(res.items);
      } catch {
        // Ignore transient search failures
      }
    },
    [isAdmin],
  );

  const loadRounds = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await adminListRounds();
      setRounds(res.rounds);
    } catch {
      // Ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadVersions();
      void loadInstitutions("");
      void loadRounds();
    }
  }, [isAdmin, loadVersions, loadInstitutions, loadRounds]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-[#5A677D] dark:border-slate-800 dark:bg-[#111C33] dark:text-slate-300">
        Sign in with the Admin key above to upload official CSV, Excel, JSON, or PDF cutoff datasets, preview parsed rows, verify errors, and publish or roll back dataset versions.
      </div>
    );
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setBanner({ type: "error", text: "Select a CSV, XLSX, JSON, or PDF file to import." });
      return;
    }
    setUploading(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("examination_code", examCode);
      fd.append("authority_code", authorityCode);
      fd.append("counselling_year", year);
      fd.append("round_number", roundNo);
      fd.append("source_name", sourceName);
      fd.append("source_url", sourceUrl);
      if (pubDate) fd.append("publication_date", pubDate);
      fd.append("is_final_round", String(isFinalRound));

      const res = await adminUploadDataset(fd);
      if (res.version_id) {
        setBanner({
          type: "success",
          text: `Staged draft '${res.version_tag}' (${res.inserted_rows} valid, ${res.duplicate_rows} duplicates, ${res.invalid_rows} invalid). Review preview and verify before publishing.`,
        });
        const preview = await adminPreviewDatasetVersion(res.version_id);
        setPreviewData(preview);
      } else {
        setBanner({
          type: "error",
          text: `Import rejected: 0 valid rows (${res.invalid_rows} invalid). ${res.errors[0] || ""}`,
        });
      }
      await loadVersions();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Dataset upload failed.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleInspect = async (versionId: number) => {
    setBusyVersionId(versionId);
    try {
      const data = await adminPreviewDatasetVersion(versionId);
      setPreviewData(data);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Unable to load preview.",
      });
    } finally {
      setBusyVersionId(null);
    }
  };

  const handlePublish = async (versionId: number) => {
    setBusyVersionId(versionId);
    try {
      const res = await adminPublishDatasetVersion(versionId);
      setBanner({
        type: "success",
        text: `Published version '${res.version_tag}' (${res.record_count} records live).`,
      });
      await loadVersions();
      if (previewData?.id === versionId) {
        setPreviewData({ ...previewData, status: "published" });
      }
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Publish failed.",
      });
    } finally {
      setBusyVersionId(null);
    }
  };

  const handleRollback = async (versionId: number) => {
    setBusyVersionId(versionId);
    try {
      const res = await adminRollbackDatasetVersion(versionId);
      setBanner({
        type: "success",
        text: `Rolled back version '${res.version_tag}'. Its records are excluded from live predictions.`,
      });
      await loadVersions();
      if (previewData?.id === versionId) {
        setPreviewData({ ...previewData, status: "rolled_back" });
      }
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Rollback failed.",
      });
    } finally {
      setBusyVersionId(null);
    }
  };

  const saveInstitutionEdits = async (id: number) => {
    try {
      await adminUpdateInstitution(id, {
        official_website: instWebsite || undefined,
        nirf_rank: instNirfRank ? Number(instNirfRank) : undefined,
        nirf_year: instNirfRank ? 2025 : undefined,
      });
      if (instFeeInr) {
        await adminUpsertInstitutionFee(id, {
          programme_group: "ALL",
          academic_year: 2026,
          annual_tuition_fee_inr: Number(instFeeInr),
          source_url: instFeeSource || "https://josaa.nic.in/",
        });
      }
      setEditingInstId(null);
      setBanner({ type: "success", text: `Updated institution #${id}.` });
      await loadInstitutions(instQuery);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Update failed.",
      });
    }
  };

  const handleSaveRound = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminUpsertRound({
        authority_code: newRoundAuth,
        year: Number(newRoundYear),
        round_number: Number(newRoundNo),
        round_label: newRoundLabel,
        is_final_round: newRoundFinal,
        is_active_year: true,
      });
      setBanner({ type: "success", text: `Saved ${newRoundAuth} ${newRoundYear} Round ${newRoundNo}.` });
      await loadRounds();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Round update failed.",
      });
    }
  };

  return (
    <div className="space-y-6">
      {banner ? (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
          }`}
        >
          {banner.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      ) : null}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "datasets" as const, label: "Import & Version Control", icon: Database },
          { key: "institutions" as const, label: "Institutions, Fees & NIRF", icon: Building2 },
          { key: "rounds" as const, label: "Counselling Years & Rounds", icon: Calendar },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                  : "border border-slate-200 bg-white text-[#202B3C] dark:border-slate-800 dark:bg-[#111C33] dark:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {subTab === "datasets" ? (
        <>
          {/* Upload Official CSV / Excel / JSON / PDF */}
          <form
            onSubmit={handleUpload}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33] dark:text-white">
              <Upload className="h-4 w-4 text-[#3478F6]" />
              Stage Official Cutoff Dataset (Human Verification Required Before Publish)
            </h2>
            <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
              Supports normalized CSV, Excel (.xlsx), JSON, or official JoSAA / CSAB / MCC allotment PDFs. Uploaded files are parsed, deduplicated, and staged in <code>draft</code> status for review.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold">Dataset File (CSV/XLSX/JSON/PDF)</label>
                <input
                  type="file"
                  accept=".csv,.xlsx,.json,.pdf"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold">Examination</label>
                <select
                  value={examCode}
                  onChange={(e) => setExamCode(e.target.value as ExamCollegeCode)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="jee_main">JEE Main</option>
                  <option value="jee_adv">JEE Advanced</option>
                  <option value="neet_ug">NEET UG</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold">Counselling Authority</label>
                <select
                  value={authorityCode}
                  onChange={(e) => setAuthorityCode(e.target.value as typeof authorityCode)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="JOSAA">JOSAA</option>
                  <option value="CSAB">CSAB</option>
                  <option value="MCC">MCC</option>
                  <option value="STATE_MEDICAL">STATE_MEDICAL</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold">Year</label>
                  <input
                    type="number"
                    required
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Round</label>
                  <input
                    type="number"
                    required
                    value={roundNo}
                    onChange={(e) => setRoundNo(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold">Official Source Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. KEA Karnataka UGNEET 2026 Round 2 Cutoff"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold">Official Source URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://..."
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold">Publication Date (Optional)</label>
                <input
                  type="date"
                  value={pubDate}
                  onChange={(e) => setPubDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={isFinalRound}
                    onChange={(e) => setIsFinalRound(e.target.checked)}
                    className="h-4 w-4"
                  />
                  Mark as Final Round for Year
                </label>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#2563EB] disabled:opacity-60"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                Validate &amp; Stage Draft Dataset
              </button>
            </div>
          </form>

          {/* Preview Drawer */}
          {previewData ? (
            <div className="rounded-2xl border border-[#3478F6]/40 bg-white p-5 shadow-sm dark:bg-[#111C33]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#101B33] dark:text-white">
                    Dataset Verification Preview: {previewData.version_tag}
                  </h3>
                  <p className="text-xs text-[#5A677D] dark:text-slate-400">
                    Total: {previewData.total_rows} • Valid Inserted: {previewData.inserted_rows} • Duplicates Skipped: {previewData.duplicate_rows} • Invalid: {previewData.invalid_rows}
                  </p>
                </div>
                <div className="flex gap-2">
                  {previewData.status !== "published" ? (
                    <button
                      type="button"
                      onClick={() => void handlePublish(previewData.id)}
                      className="rounded-xl bg-[#16A36A] px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Verify &amp; Publish Live
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleRollback(previewData.id)}
                      className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      Rollback Version
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewData(null)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-700"
                  >
                    Close Preview
                  </button>
                </div>
              </div>

              {previewData.errors.length > 0 ? (
                <div className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <strong>Import Validation Errors (first {previewData.errors.length}):</strong>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5 font-mono text-[11px]">
                    {previewData.errors.slice(0, 10).map((er, i) => (
                      <li key={i}>{er}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="mt-3 max-h-60 overflow-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-slate-200 font-bold uppercase text-[#5A677D] dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Institute</th>
                      <th className="py-1.5 pr-3">Programme</th>
                      <th className="py-1.5 pr-3">Quota</th>
                      <th className="py-1.5 pr-3">Category</th>
                      <th className="py-1.5 pr-3">OR – CR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {previewData.preview.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 pr-3 font-medium">{String(row.institute_name || "")}</td>
                        <td className="py-1.5 pr-3">{String(row.programme_name || "")}</td>
                        <td className="py-1.5 pr-3">{String(row.quota_code || "")}</td>
                        <td className="py-1.5 pr-3">{String(row.category_code || "")}</td>
                        <td className="py-1.5 pr-3 font-mono">
                          #{String(row.opening_rank)} – #{String(row.closing_rank)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* Version Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#101B33] dark:text-white">
                Versioned Dataset Registry ({versions.length})
              </h3>
              {loadingVersions ? <Loader2 className="h-4 w-4 animate-spin text-[#3478F6]" /> : null}
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-[#5A677D] dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">Version Tag</th>
                    <th className="py-2 pr-3">Exam / Auth / Round</th>
                    <th className="py-2 pr-3">Rows</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {versions.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold">
                        {v.version_tag}
                      </td>
                      <td className="py-2.5 pr-3">
                        {v.examination_code} • {v.authority_code} • {v.counselling_year} R{v.round_number}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">
                        {v.record_count.toLocaleString("en-IN")}
                        {v.invalid_rows ? ` (${v.invalid_rows} invalid)` : ""}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            v.status === "published"
                              ? "bg-emerald-50 text-emerald-700"
                              : v.status === "draft"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyVersionId === v.id}
                            onClick={() => void handleInspect(v.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold dark:border-slate-700"
                          >
                            <Eye className="h-3 w-3" /> Preview
                          </button>
                          {v.status !== "published" ? (
                            <button
                              type="button"
                              disabled={busyVersionId === v.id}
                              onClick={() => void handlePublish(v.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyVersionId === v.id}
                              onClick={() => void handleRollback(v.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                            >
                              <RotateCcw className="h-3 w-3" /> Rollback
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {subTab === "institutions" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[#101B33] dark:text-white">
              Manage Institutions, Fees &amp; Verified NIRF Rankings
            </h3>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search college name or state..."
                  value={instQuery}
                  onChange={(e) => {
                    setInstQuery(e.target.value);
                    void loadInstitutions(e.target.value);
                  }}
                  className="rounded-xl border border-slate-200 py-1.5 pr-3 pl-8 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase text-[#5A677D] dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">College</th>
                  <th className="py-2 pr-3">Type / State</th>
                  <th className="py-2 pr-3">NIRF</th>
                  <th className="py-2 pr-3">Annual Tuition Fee</th>
                  <th className="py-2 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {institutions.map((inst) => (
                  <tr key={inst.id}>
                    <td className="py-2.5 pr-3 font-semibold">{inst.name}</td>
                    <td className="py-2.5 pr-3">
                      {inst.college_type} • {inst.city || "—"}, {inst.state || "—"}
                    </td>
                    <td className="py-2.5 pr-3">{inst.nirf_rank ? `#${inst.nirf_rank}` : "Data unavailable"}</td>
                    <td className="py-2.5 pr-3">
                      {inst.annual_tuition_fee_inr
                        ? `₹${inst.annual_tuition_fee_inr.toLocaleString("en-IN")}`
                        : "Data unavailable"}
                    </td>
                    <td className="py-2.5 text-right">
                      {editingInstId === inst.id ? (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <input
                            type="number"
                            placeholder="NIRF #"
                            value={instNirfRank}
                            onChange={(e) => setInstNirfRank(e.target.value)}
                            className="w-20 rounded border px-2 py-1 text-xs dark:bg-slate-900"
                          />
                          <input
                            type="number"
                            placeholder="Fee ₹"
                            value={instFeeInr}
                            onChange={(e) => setInstFeeInr(e.target.value)}
                            className="w-24 rounded border px-2 py-1 text-xs dark:bg-slate-900"
                          />
                          <input
                            type="url"
                            placeholder="Official website"
                            value={instWebsite}
                            onChange={(e) => setInstWebsite(e.target.value)}
                            className="w-36 rounded border px-2 py-1 text-xs dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => void saveInstitutionEdits(inst.id)}
                            className="rounded bg-[#16A36A] px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingInstId(inst.id);
                            setInstWebsite(inst.official_website || "");
                            setInstNirfRank(inst.nirf_rank ? String(inst.nirf_rank) : "");
                            setInstFeeInr(inst.annual_tuition_fee_inr ? String(inst.annual_tuition_fee_inr) : "");
                            setInstFeeSource(inst.official_website || "https://josaa.nic.in/");
                          }}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold dark:border-slate-700"
                        >
                          Edit Metadata / Fee
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {subTab === "rounds" ? (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveRound}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-6 dark:border-slate-800 dark:bg-[#111C33]"
          >
            <select
              value={newRoundAuth}
              onChange={(e) => setNewRoundAuth(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="JOSAA">JOSAA</option>
              <option value="CSAB">CSAB</option>
              <option value="MCC">MCC</option>
              <option value="STATE_MEDICAL">STATE_MEDICAL</option>
            </select>
            <input
              type="number"
              value={newRoundYear}
              onChange={(e) => setNewRoundYear(e.target.value)}
              placeholder="Year"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="number"
              value={newRoundNo}
              onChange={(e) => setNewRoundNo(e.target.value)}
              placeholder="Round #"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="text"
              value={newRoundLabel}
              onChange={(e) => setNewRoundLabel(e.target.value)}
              placeholder="Round Label"
              className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={newRoundFinal}
                  onChange={(e) => setNewRoundFinal(e.target.checked)}
                  className="mr-1.5"
                />
                Final
              </label>
              <button
                type="submit"
                className="rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-bold text-white"
              >
                Save Round
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
            <h3 className="mb-3 text-sm font-bold">Configured Counselling Rounds ({rounds.length})</h3>
            <div className="flex flex-wrap gap-2">
              {rounds.map((r) => (
                <span
                  key={r.id}
                  className="rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-[#0B1221]"
                >
                  <strong>{r.authority_code}</strong> {r.year} • {r.round_label}
                  {r.is_final_round ? " (Final)" : ""}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
