"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Cpu,
  Database,
  Edit3,
  FilePlus2,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
} from "lucide-react";

import { AdminDatasetManager } from "@/components/AdminDatasetManager";
import { AdminTestStudioPanel } from "@/components/test-studio/AdminTestStudioPanel";
import {
  ApiError,
  adminCreateExam,
  adminDeleteExam,
  adminListExams,
  adminLogin,
  adminLogout,
  adminTrainExam,
  adminUpdateExam,
  fetchAdminAuthStatus,
  fetchExamDetail,
} from "@/lib/api";
import {
  createStarterExamBlueprint,
  formatCandidatesCompact,
  rebalanceSubjectWeights,
  validateBlueprintInvariants,
} from "@/lib/blueprintUtils";
import type {
  CategoryConfig,
  ExamBlueprintConfig,
  ExamSummary,
  RankScale,
  ScoreCurve,
  ShiftConfig,
  SubjectConfig,
} from "@/lib/types";

export function AdminExamManager() {
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [editorMode, setEditorMode] = useState<"create" | "edit" | null>(null);
  const [draft, setDraft] = useState<ExamBlueprintConfig>(createStarterExamBlueprint);
  const [rawJsonMode, setRawJsonMode] = useState<boolean>(false);
  const [rawJsonText, setRawJsonText] = useState<string>("");
  const [rawJsonError, setRawJsonError] = useState<string | null>(null);

  const [busyExamId, setBusyExamId] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [authConfigured, setAuthConfigured] = useState<boolean>(true);
  const [adminKeyInput, setAdminKeyInput] = useState<string>("");
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);
  const [adminTab, setAdminTab] = useState<"exams" | "datasets" | "test_studio">("exams");

  const loadExams = useCallback(async () => {
    setLoading(true);
    try {
      const [list, authStatus] = await Promise.all([
        adminListExams(),
        fetchAdminAuthStatus().catch(() => ({ authenticated: false, configured: false })),
      ]);
      setExams(list);
      setIsAdmin(authStatus.authenticated);
      setAuthConfigured(authStatus.configured);
      if (!authStatus.authenticated) {
        setEditorMode(null);
      }
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError
            ? err.detail
            : "Cannot reach FastAPI Admin API on port 8000.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKeyInput.trim()) return;
    setAuthSubmitting(true);
    setBanner(null);
    try {
      const status = await adminLogin(adminKeyInput.trim());
      setIsAdmin(status.authenticated);
      setAuthConfigured(status.configured);
      setAdminKeyInput("");
      setBanner({ type: "success", text: "Admin session unlocked. Editing and training enabled." });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Admin authentication failed.",
      });
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setAuthSubmitting(true);
    setBanner(null);
    try {
      await adminLogout();
      setIsAdmin(false);
      setEditorMode(null);
      setBanner({ type: "success", text: "Signed out of Admin session." });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Failed to sign out.",
      });
    } finally {
      setAuthSubmitting(false);
    }
  };

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const openCreate = () => {
    const starter = createStarterExamBlueprint();
    setDraft(starter);
    setRawJsonText(JSON.stringify(starter, null, 2));
    setRawJsonError(null);
    setEditorMode("create");
    setBanner(null);
  };

  const openEdit = async (examId: string) => {
    setBusyExamId(examId);
    setBanner(null);
    try {
      const detail = await fetchExamDetail(examId);
      setDraft(detail.blueprint);
      setRawJsonText(JSON.stringify(detail.blueprint, null, 2));
      setRawJsonError(null);
      setEditorMode("edit");
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Failed to fetch exam detail.",
      });
    } finally {
      setBusyExamId(null);
    }
  };

  const syncDraft = (next: ExamBlueprintConfig) => {
    setDraft(next);
    setRawJsonText(JSON.stringify(next, null, 2));
    setRawJsonError(null);
  };

  const handleRawJsonChange = (text: string) => {
    setRawJsonText(text);
    try {
      const parsed = JSON.parse(text) as ExamBlueprintConfig;
      setDraft(parsed);
      setRawJsonError(null);
    } catch (err) {
      setRawJsonError(err instanceof Error ? err.message : "Invalid JSON syntax");
    }
  };

  const handleSave = async (autoTrain: boolean) => {
    if (rawJsonError) {
      setBanner({ type: "error", text: `Fix JSON syntax error first: ${rawJsonError}` });
      return;
    }
    const invariantErrors = validateBlueprintInvariants(draft);
    if (invariantErrors.length > 0) {
      setBanner({ type: "error", text: invariantErrors[0] });
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      if (editorMode === "create") {
        await adminCreateExam(draft, autoTrain);
        setBanner({
          type: "success",
          text: autoTrain
            ? `Created '${draft.exam_id}' and trained models/${draft.exam_id}.joblib.`
            : `Created configs/${draft.exam_id}.json.`,
        });
      } else if (editorMode === "edit") {
        await adminUpdateExam(draft.exam_id, draft, autoTrain);
        setBanner({
          type: "success",
          text: autoTrain
            ? `Updated '${draft.exam_id}' and retrained models/${draft.exam_id}.joblib.`
            : `Updated configs/${draft.exam_id}.json.`,
        });
      }
      setEditorMode(null);
      await loadExams();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : "Failed to save exam blueprint.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTrain = async (examId: string) => {
    setBusyExamId(examId);
    setBanner(null);
    try {
      const res = await adminTrainExam(examId);
      setBanner({
        type: "success",
        text: `Trained ${res.exam_id} (80% interval coverage: ${((res.metrics.val_interval_coverage ?? 0) * 100).toFixed(1)}%).`,
      });
      await loadExams();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : `Training failed for ${examId}.`,
      });
    } finally {
      setBusyExamId(null);
    }
  };

  const handleDelete = async (examId: string) => {
    setBusyExamId(examId);
    setBanner(null);
    try {
      await adminDeleteExam(examId);
      if (editorMode === "edit" && draft.exam_id === examId) {
        setEditorMode(null);
      }
      setBanner({ type: "success", text: `Deleted blueprint and model for '${examId}'.` });
      await loadExams();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof ApiError ? err.detail : `Delete failed for ${examId}.`,
      });
    } finally {
      setBusyExamId(null);
    }
  };

  const invariantErrors = rawJsonError ? [rawJsonError] : validateBlueprintInvariants(draft);

  return (
    <div className="space-y-6">
      <div className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl border border-indigo-100/90 bg-white/95 p-6 shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500"
        />
        <div>
          <div className="flex items-center gap-2.5 pt-1">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Admin Exam Blueprint Manager
            </h1>
            {isAdmin ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Unlocked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200/80">
                <Lock className="h-3.5 w-3.5" />
                Read-Only
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? "Create, edit, or delete declarative JSON blueprints in configs/ and train LightGBM quantile models in models/."
              : "Public visitors can inspect registered exam blueprints below. Only an authenticated Admin can create, edit, delete, or train models."}
          </p>
        </div>

        {isAdmin ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={authSubmitting}
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:opacity-95"
            >
              <FilePlus2 className="h-4 w-4" />
              New Exam Blueprint
            </button>
          </div>
        ) : null}
      </div>

      {!isAdmin ? (
        <form
          onSubmit={(e) => void handleLogin(e)}
          className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/80 via-white to-violet-50/70 p-5 shadow-2xs"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Admin Sign-In Required to Edit</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {authConfigured
                  ? "Enter the Admin Passkey configured in RANK_PREDICTOR_ADMIN_KEY to unlock Exam Manager editing."
                  : "Server RANK_PREDICTOR_ADMIN_KEY is not configured; editing endpoints are locked."}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <input
              type="password"
              value={adminKeyInput}
              onChange={(e) => setAdminKeyInput(e.target.value)}
              placeholder="Enter Admin Passkey"
              disabled={!authConfigured || authSubmitting}
              className="min-w-[220px] flex-1 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={!authConfigured || authSubmitting || !adminKeyInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {authSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Unlock Exam Manager
            </button>
          </div>
        </form>
      ) : null}

      {banner ? (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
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

      {/* Top Admin Workspace Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setAdminTab("exams")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            adminTab === "exams"
              ? "bg-[#101B33] text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Cpu className="h-3.5 w-3.5" />
          Exam Blueprints &amp; Rank Models
        </button>
        <button
          type="button"
          onClick={() => setAdminTab("datasets")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            adminTab === "datasets"
              ? "bg-[#101B33] text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Database className="h-3.5 w-3.5" />
          College Cutoff Datasets, Fees &amp; Rollbacks
        </button>
        <button
          type="button"
          onClick={() => setAdminTab("test_studio")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
            adminTab === "test_studio"
              ? "bg-[#101B33] text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          ExamRank Test Studio (Patterns, Queue, Billing &amp; AI Costs)
        </button>
      </div>

      {adminTab === "datasets" ? (
        <AdminDatasetManager isAdmin={isAdmin} />
      ) : null}

      {adminTab === "test_studio" ? (
        <AdminTestStudioPanel isAdmin={isAdmin} />
      ) : null}

      {adminTab === "exams" ? (
        <>
          {/* Registered Exams Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Registered Exam Blueprints ({exams.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading blueprints...
          </div>
        ) : exams.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No exam blueprints found. Click <strong>New Exam Blueprint</strong> to create one.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {exams.map((exam) => {
              const isBusy = busyExamId === exam.exam_id;
              return (
                <div
                  key={exam.exam_id}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-slate-50/60"
                >
                  <div className="min-w-[240px]">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: exam.theme_accent }}
                      />
                      <span className="font-semibold text-slate-900">{exam.display_name}</span>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                        {exam.exam_id}
                      </code>
                      {!exam.is_active ? (
                        <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          Inactive
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
                      <span>{exam.conducting_body}</span>
                      <span>•</span>
                      <span>{formatCandidatesCompact(exam.total_candidates)} candidates</span>
                      <span>•</span>
                      <span>Max {exam.scoring.total_max_marks} marks</span>
                      <span>•</span>
                      <span>{exam.subject_count} subjects / {exam.shift_count} shifts</span>
                      {exam.model_ready && exam.metrics.val_interval_coverage ? (
                        <>
                          <span>•</span>
                          <span className="text-emerald-700">
                            80% Coverage {(exam.metrics.val_interval_coverage * 100).toFixed(1)}%
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        exam.model_ready
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {exam.model_ready ? "Model Ready" : "Not Trained"}
                    </span>

                    {isAdmin ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTrain(exam.exam_id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Cpu className="h-3.5 w-3.5" />
                          )}
                          {exam.model_ready ? "Retrain" : "Train Model"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void openEdit(exam.exam_id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(exam.exam_id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create / Edit Modal Drawer */}
      {isAdmin && editorMode ? (
        <section className="rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editorMode === "create"
                  ? "Create New Exam Blueprint"
                  : `Edit Blueprint: ${draft.exam_id}`}
              </h2>
              <p className="text-xs text-slate-500">
                Enforces canonical JSON schema invariants from <code>GEMINI.md</code> &amp;{" "}
                <code>configs/schema.json</code>.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRawJsonMode((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {rawJsonMode ? <Sliders className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
                {rawJsonMode ? "Form Builder" : "Raw JSON"}
              </button>
              <button
                type="button"
                onClick={() => setEditorMode(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>

          {/* Live Invariant Status */}
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
              invariantErrors.length === 0
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            {invariantErrors.length === 0 ? (
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                All schema invariants satisfied. Ready to save or train.
              </div>
            ) : (
              <ul className="list-disc space-y-1 pl-4">
                {invariantErrors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            )}
          </div>

          {rawJsonMode ? (
            <div className="mt-5">
              <textarea
                value={rawJsonText}
                onChange={(e) => handleRawJsonChange(e.target.value)}
                rows={24}
                spellCheck={false}
                className="w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:border-slate-900 focus:outline-none"
              />
            </div>
          ) : (
            <div className="mt-6 space-y-8">
              {/* Metadata & Scoring */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Exam ID</label>
                  <input
                    type="text"
                    disabled={editorMode === "edit"}
                    value={draft.exam_id}
                    onChange={(e) => syncDraft({ ...draft, exam_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={draft.display_name}
                    onChange={(e) => syncDraft({ ...draft, display_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Short Name
                  </label>
                  <input
                    type="text"
                    value={draft.short_name}
                    onChange={(e) => syncDraft({ ...draft, short_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Total Candidates
                  </label>
                  <input
                    type="number"
                    value={draft.total_candidates}
                    onChange={(e) =>
                      syncDraft({ ...draft, total_candidates: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Conducting Body
                  </label>
                  <input
                    type="text"
                    value={draft.conducting_body}
                    onChange={(e) => syncDraft({ ...draft, conducting_body: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Rank Scale
                  </label>
                  <select
                    value={draft.scoring.rank_scale}
                    onChange={(e) =>
                      syncDraft({
                        ...draft,
                        scoring: { ...draft.scoring, rank_scale: e.target.value as RankScale },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="AIR">AIR</option>
                    <option value="PERCENTILE_FIRST">PERCENTILE_FIRST</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Max / Min Marks
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={draft.scoring.total_max_marks}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          scoring: { ...draft.scoring, total_max_marks: Number(e.target.value) },
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      value={draft.scoring.min_possible_marks}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          scoring: {
                            ...draft.scoring,
                            min_possible_marks: Number(e.target.value),
                          },
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Accent &amp; Status
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={draft.theme_accent}
                      onChange={(e) => syncDraft({ ...draft, theme_accent: e.target.value })}
                      className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                    />
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={draft.is_active}
                        onChange={(e) => syncDraft({ ...draft, is_active: e.target.checked })}
                      />
                      Active
                    </label>
                  </div>
                </div>
              </div>

              {/* Subjects Editor */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Subjects</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const balanced = rebalanceSubjectWeights(draft.subjects);
                        const sumMax = balanced.reduce((a, s) => a + s.max_marks, 0);
                        const sumMin = balanced.reduce((a, s) => a + s.min_marks, 0);
                        syncDraft({
                          ...draft,
                          subjects: balanced,
                          scoring: {
                            ...draft.scoring,
                            total_max_marks: sumMax,
                            min_possible_marks: sumMin,
                          },
                        });
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Sync Totals &amp; Weights
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextSubj: SubjectConfig = {
                          id: `subject_${draft.subjects.length + 1}`,
                          label: `Subject ${draft.subjects.length + 1}`,
                          max_marks: 50,
                          min_marks: -10,
                          weight: 0.25,
                          difficulty_sensitivity: 1.0,
                          tie_breaker_priority: draft.subjects.length + 1,
                        };
                        syncDraft({ ...draft, subjects: [...draft.subjects, nextSubj] });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Subject
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {draft.subjects.map((subj, idx) => (
                    <div
                      key={`${idx}-${subj.id}`}
                      className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-7"
                    >
                      <input
                        placeholder="id"
                        value={subj.id}
                        onChange={(e) => {
                          const next = [...draft.subjects];
                          next[idx] = { ...subj, id: e.target.value };
                          syncDraft({ ...draft, subjects: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                      />
                      <input
                        placeholder="Label"
                        value={subj.label}
                        onChange={(e) => {
                          const next = [...draft.subjects];
                          next[idx] = { ...subj, label: e.target.value };
                          syncDraft({ ...draft, subjects: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="number"
                        title="Max marks"
                        value={subj.max_marks}
                        onChange={(e) => {
                          const next = [...draft.subjects];
                          next[idx] = { ...subj, max_marks: Number(e.target.value) };
                          syncDraft({ ...draft, subjects: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        title="Min marks"
                        value={subj.min_marks}
                        onChange={(e) => {
                          const next = [...draft.subjects];
                          next[idx] = { ...subj, min_marks: Number(e.target.value) };
                          syncDraft({ ...draft, subjects: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.01"
                        title="Weight"
                        value={subj.weight}
                        onChange={(e) => {
                          const next = [...draft.subjects];
                          next[idx] = { ...subj, weight: Number(e.target.value) };
                          syncDraft({ ...draft, subjects: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        title="Tie priority"
                        value={subj.tie_breaker_priority}
                        onChange={(e) => {
                          const next = [...draft.subjects];
                          next[idx] = { ...subj, tie_breaker_priority: Number(e.target.value) };
                          syncDraft({ ...draft, subjects: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={draft.subjects.length <= 1}
                        onClick={() => {
                          const next = draft.subjects.filter((_, i) => i !== idx);
                          syncDraft({ ...draft, subjects: next });
                        }}
                        className="rounded border border-rose-200 bg-white px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shifts & Categories Summary Editors */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">Shifts</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const nextShift: ShiftConfig = {
                          id: `shift_${draft.shifts.length + 1}`,
                          label: `Shift ${draft.shifts.length + 1}`,
                          difficulty_index: 0,
                          mean_shift_offset: 0,
                          std_scale: 1,
                          candidate_share: 0.25,
                        };
                        syncDraft({ ...draft, shifts: [...draft.shifts, nextShift] });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Shift
                    </button>
                  </div>
                  {draft.shifts.map((shift, idx) => (
                    <div
                      key={`${idx}-${shift.id}`}
                      className="grid grid-cols-5 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                    >
                      <input
                        value={shift.id}
                        onChange={(e) => {
                          const next = [...draft.shifts];
                          next[idx] = { ...shift, id: e.target.value };
                          syncDraft({ ...draft, shifts: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                      />
                      <input
                        value={shift.label}
                        onChange={(e) => {
                          const next = [...draft.shifts];
                          next[idx] = { ...shift, label: e.target.value };
                          syncDraft({ ...draft, shifts: next });
                        }}
                        className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="number"
                        step="0.05"
                        title="Candidate share"
                        value={shift.candidate_share}
                        onChange={(e) => {
                          const next = [...draft.shifts];
                          next[idx] = { ...shift, candidate_share: Number(e.target.value) };
                          syncDraft({ ...draft, shifts: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={draft.shifts.length <= 1}
                        onClick={() => {
                          const next = draft.shifts.filter((_, i) => i !== idx);
                          syncDraft({ ...draft, shifts: next });
                        }}
                        className="rounded border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">Categories</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const nextCat: CategoryConfig = {
                          id: `CAT_${draft.categories.length + 1}`,
                          label: `Category ${draft.categories.length + 1}`,
                          population_share: 0.1,
                          cutoff_percentile: 70,
                          rank_ratio_multiplier: 0.25,
                        };
                        syncDraft({ ...draft, categories: [...draft.categories, nextCat] });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Category
                    </button>
                  </div>
                  {draft.categories.map((cat, idx) => (
                    <div
                      key={`${idx}-${cat.id}`}
                      className="grid grid-cols-5 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                    >
                      <input
                        value={cat.id}
                        onChange={(e) => {
                          const next = [...draft.categories];
                          next[idx] = { ...cat, id: e.target.value };
                          syncDraft({ ...draft, categories: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                      />
                      <input
                        value={cat.label}
                        onChange={(e) => {
                          const next = [...draft.categories];
                          next[idx] = { ...cat, label: e.target.value };
                          syncDraft({ ...draft, categories: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="number"
                        step="0.01"
                        title="Population share"
                        value={cat.population_share}
                        onChange={(e) => {
                          const next = [...draft.categories];
                          next[idx] = { ...cat, population_share: Number(e.target.value) };
                          syncDraft({ ...draft, categories: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.01"
                        title="Rank ratio multiplier"
                        value={cat.rank_ratio_multiplier}
                        onChange={(e) => {
                          const next = [...draft.categories];
                          next[idx] = { ...cat, rank_ratio_multiplier: Number(e.target.value) };
                          syncDraft({ ...draft, categories: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={draft.categories.length <= 1}
                        onClick={() => {
                          const next = draft.categories.filter((_, i) => i !== idx);
                          syncDraft({ ...draft, categories: next });
                        }}
                        className="rounded border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Distribution Profile Anchors */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Distribution Calibration Anchors
                </h3>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Score Curve
                    </label>
                    <select
                      value={draft.distribution_profile.score_curve}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          distribution_profile: {
                            ...draft.distribution_profile,
                            score_curve: e.target.value as ScoreCurve,
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="power_tail">power_tail</option>
                      <option value="skewed_normal">skewed_normal</option>
                      <option value="bimodal_competitive">bimodal_competitive</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Median Marks
                    </label>
                    <input
                      type="number"
                      value={draft.distribution_profile.median_marks}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          distribution_profile: {
                            ...draft.distribution_profile,
                            median_marks: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Top 10% Marks
                    </label>
                    <input
                      type="number"
                      value={draft.distribution_profile.top_10_percent_marks}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          distribution_profile: {
                            ...draft.distribution_profile,
                            top_10_percent_marks: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Top 1% Marks
                    </label>
                    <input
                      type="number"
                      value={draft.distribution_profile.top_1_percent_marks}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          distribution_profile: {
                            ...draft.distribution_profile,
                            top_1_percent_marks: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Top 0.1% Marks
                    </label>
                    <input
                      type="number"
                      value={draft.distribution_profile.top_0_1_percent_marks}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          distribution_profile: {
                            ...draft.distribution_profile,
                            top_0_1_percent_marks: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Noise Std (Marks)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={draft.distribution_profile.noise_std_marks}
                      onChange={(e) =>
                        syncDraft({
                          ...draft,
                          distribution_profile: {
                            ...draft.distribution_profile,
                            noise_std_marks: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={saving || invariantErrors.length > 0}
              onClick={() => void handleSave(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Save Blueprint
            </button>
            <button
              type="button"
              disabled={saving || invariantErrors.length > 0}
              onClick={() => void handleSave(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />}
              Save &amp; Train LightGBM Model
            </button>
          </div>
        </section>
      ) : null}
        </>
      ) : null}
    </div>
  );
}
