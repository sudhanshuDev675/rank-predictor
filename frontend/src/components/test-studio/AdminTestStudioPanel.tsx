"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Coins,
  Database,
  FileWarning,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";

import { MathText } from "@/components/test-studio/MathText";
import {
  adminResolveReport,
  adminReviewQuestion,
  adminSeedStarterBank,
  adminToggleUserActive,
  adminUpdateExamSettings,
  adminUpdateFairUsage,
  adminVerifyConfirmed2027,
  adminVerifyPattern,
  fetchAdminEnvStatus,
  fetchAdminPatterns,
  fetchAdminReviewQueue,
  fetchAdminTestStudioOverview,
} from "@/lib/testStudioApi";

import type {
  AdminEnvStatusData,
  AdminReviewQueueData,
  AdminTestStudioOverviewData,
  StudioExamPattern,
} from "@/lib/testStudioTypes";

export function AdminTestStudioPanel({ isAdmin }: { isAdmin: boolean }) {
  const [overview, setOverview] = useState<AdminTestStudioOverviewData | null>(null);
  const [envStatus, setEnvStatus] = useState<AdminEnvStatusData | null>(null);
  const [patterns, setPatterns] = useState<StudioExamPattern[]>([]);
  const [sourceUrlDraft, setSourceUrlDraft] = useState<Record<number, string>>({});
  const [queue, setQueue] = useState<AdminReviewQueueData>({ questions: [], open_reports: [] });
  const [fairDraft, setFairDraft] = useState({
    fresh_ai_questions_limit: 120,
    regenerations_limit: 20,
    explanations_limit: 80,
    bank_practice_limit: 2500,
    max_concurrent_jobs_per_user: 2,
  });
  const [examLimitDrafts, setExamLimitDrafts] = useState<Record<string, number>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadAdminStudio() {
    if (!isAdmin) return;
    try {
      const [ov, pats, q, env] = await Promise.all([
        fetchAdminTestStudioOverview(),
        fetchAdminPatterns(),
        fetchAdminReviewQueue("flagged_review"),
        fetchAdminEnvStatus(),
      ]);
      setOverview(ov);
      setEnvStatus(env);
      if (ov.fair_usage_config) {
        setFairDraft(ov.fair_usage_config);
      }
      if (ov.exam_metrics) {
        const nextLimits: Record<string, number> = {};
        for (const em of ov.exam_metrics) {
          nextLimits[em.examination_code] = em.daily_test_limit;
        }
        setExamLimitDrafts(nextLimits);
      }
      setPatterns(pats);
      setQueue(q);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to load Admin Test Studio data.");
    }
  }

  useEffect(() => {
    void loadAdminStudio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Sign in with the Admin Passkey above to review ExamRank Test Studio patterns, validation queues, ₹49 subscriptions, and AI costs.
      </div>
    );
  }

  const bm = overview?.business_metrics || {};

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-medium text-blue-900">
          {msg}
        </div>
      )}

      {/* Production Infrastructure Readiness & One-Click Admin Operators */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33]">
            <Database className="h-4 w-4 text-[#3478F6]" /> Production Infrastructure &amp; Admin Operators
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => {
                setBusyAction("verify2027");
                void adminVerifyConfirmed2027()
                  .then((r) => {
                    setMsg(
                      `Verified ${r.verified_count} published 2027 bulletins (${r.verified_exam_codes.join(", ")}). ${r.awaiting_count} exams remain unverified awaiting official 2027 notices.`
                    );
                    return loadAdminStudio();
                  })
                  .catch((err) => setMsg(err instanceof Error ? err.message : "Verification action failed."))
                  .finally(() => setBusyAction(null));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {busyAction === "verify2027" ? "Verifying..." : "Verify Confirmed 2027 Bulletins"}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => {
                setBusyAction("seedBank");
                void adminSeedStarterBank()
                  .then((r) => {
                    setMsg(
                      `Starter bank synchronized: ${r.total_inserted} new questions inserted; ${r.total_validated_questions} total validated questions active across all 12 exams.`
                    );
                    return loadAdminStudio();
                  })
                  .catch((err) => setMsg(err instanceof Error ? err.message : "Bank seeding failed."))
                  .finally(() => setBusyAction(null));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {busyAction === "seedBank" ? "Seeding..." : "Seed Verified 12-Exam Starter Bank"}
            </button>
          </div>
        </div>

        {envStatus && (
          <div className="mt-4 space-y-3">
            {envStatus.database.warning && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Database Warning:</strong> {envStatus.database.warning}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl bg-[#F5F7FB] p-3">
                <div className="text-slate-500">Test Studio Database</div>
                <div className={`mt-1 font-bold ${envStatus.database.persistent ? "text-[#16A36A]" : "text-amber-700"}`}>
                  {envStatus.database.driver.toUpperCase()} ({envStatus.database.persistent ? "Persistent" : "Ephemeral /tmp"})
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F7FB] p-3">
                <div className="text-slate-500">AI Providers (LLM Keys)</div>
                <div className="mt-1 font-bold text-[#101B33]">
                  {[
                    envStatus.ai_providers.gemini ? "Gemini" : null,
                    envStatus.ai_providers.openai ? "OpenAI" : null,
                    envStatus.ai_providers.anthropic ? "Anthropic" : null,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Bank-First Mode Only (No Key Set)"}
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F7FB] p-3">
                <div className="text-slate-500">Razorpay Checkout</div>
                <div className={`mt-1 font-bold ${envStatus.razorpay.configured ? "text-[#16A36A]" : "text-amber-700"}`}>
                  {envStatus.razorpay.configured ? `Enabled (${envStatus.razorpay.mode.toUpperCase()})` : "Not Configured"}
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F7FB] p-3">
                <div className="text-slate-500">Google OAuth &amp; Secrets</div>
                <div className="mt-1 font-bold text-[#101B33]">
                  OAuth: {envStatus.google_oauth_configured ? "Ready" : "Email Only"} · JWT:{" "}
                  {envStatus.security_secrets.auth_secret_dedicated ? "Dedicated" : "Derived"}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 text-xs">
              <div className="font-semibold text-[#101B33]">
                Validated Question Bank Coverage ({envStatus.total_validated_questions} questions total)
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {envStatus.question_bank_by_exam.map((b) => (
                  <span
                    key={b.examination_code}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      b.validated_questions >= 5
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {b.short_name}: {b.validated_questions} Qs
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Recorded Business & AI Cost Metrics (Strictly non-fabricated) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33]">
            <Coins className="h-4 w-4 text-[#3478F6]" /> Recorded Revenue, Subscriptions &amp; AI Cost Ledger
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
            Source: {bm.data_origin || "recorded_database_metrics"}
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {[
            { k: "Registered Students", v: bm.total_registered_students ?? 0 },
            { k: "Active ₹49/mo Subscribers", v: bm.active_paid_subscribers ?? 0 },
            { k: "MRR (INR)", v: `₹${bm.monthly_recurring_revenue_inr ?? 0}` },
            { k: "Captured Revenue (30d)", v: `₹${bm.captured_revenue_30d_inr ?? 0}` },
            { k: "AI Spend Today / 30d", v: `₹${bm.ai_spend_today_inr ?? 0} / ₹${bm.ai_spend_30d_inr ?? 0}` },
            { k: "AI Cost / Subscriber", v: bm.ai_cost_per_subscriber_inr != null ? `₹${bm.ai_cost_per_subscriber_inr}` : "N/A" },
            { k: "Bank Reuse Rate", v: bm.question_bank_reuse_rate_pct != null ? `${bm.question_bank_reuse_rate_pct}%` : "N/A" },
            { k: "Est. Contribution Margin (30d)", v: `₹${bm.estimated_contribution_margin_inr ?? 0}` },
            { k: `Tests Generated Today (${bm.today_ist_date || "IST"})`, v: bm.total_tests_generated_today_ist ?? 0 },
            { k: "Scheduled Switches / Cancellations", v: `${bm.scheduled_switches_count ?? 0} / ${bm.subscriptions_cancelled ?? 0}` },
            { k: "Payment Failures (30d)", v: bm.payment_failures_30d ?? 0 },
            {
              k: "Funnel (Demo Start → Pay Verified)",
              v: `${overview?.funnel_metrics?.demo_started ?? 0} → ${overview?.funnel_metrics?.payment_verified ?? 0}`,
            },
          ].map((stat) => (
            <div key={stat.k} className="rounded-xl bg-[#F5F7FB] p-3">
              <div className="text-slate-500">{stat.k}</div>
              <div className="mt-1 text-lg font-extrabold text-[#101B33]">{stat.v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Per-Examination Subscribers, Revenue, Daily Usage & Availability */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#101B33]">
            Per-Examination Subscriptions, Revenue &amp; Daily Limit Controls (₹49/mo)
          </h2>
          <span className="text-xs text-slate-500">IST Reset: {bm.today_ist_date || "Asia/Kolkata"}</span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Examination</th>
                <th className="py-2 pr-3 font-semibold">Active Subs</th>
                <th className="py-2 pr-3 font-semibold">Monthly Rev</th>
                <th className="py-2 pr-3 font-semibold">Today (IST)</th>
                <th className="py-2 pr-3 font-semibold">Total Papers</th>
                <th className="py-2 pr-3 font-semibold">Pending Switches</th>
                <th className="py-2 pr-3 font-semibold">Daily Limit</th>
                <th className="py-2 font-semibold">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(overview?.exam_metrics || []).map((em) => (
                <tr key={em.examination_code}>
                  <td className="py-2.5 pr-3 font-semibold text-[#101B33]">
                    {em.examination_name}{" "}
                    <span className="text-[10px] font-normal text-slate-400">({em.examination_code})</span>
                  </td>
                  <td className="py-2.5 pr-3 font-bold">{em.active_subscribers}</td>
                  <td className="py-2.5 pr-3">₹{em.monthly_revenue_inr}</td>
                  <td className="py-2.5 pr-3">{em.tests_generated_today_ist}</td>
                  <td className="py-2.5 pr-3">{em.total_papers_generated}</td>
                  <td className="py-2.5 pr-3">{em.pending_switches_to_exam}</td>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={examLimitDrafts[em.examination_code] ?? em.daily_test_limit}
                        onChange={(e) =>
                          setExamLimitDrafts((prev) => ({
                            ...prev,
                            [em.examination_code]: Number(e.target.value) || 1,
                          }))
                        }
                        className="w-14 rounded border border-slate-300 px-1.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void adminUpdateExamSettings(em.examination_code, {
                            daily_test_limit: examLimitDrafts[em.examination_code] ?? em.daily_test_limit,
                          }).then(() => {
                            setMsg(`Updated daily test limit for ${em.short_name}.`);
                            void loadAdminStudio();
                          })
                        }
                        className="rounded bg-[#101B33] px-2 py-1 text-[11px] font-semibold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void adminUpdateExamSettings(em.examination_code, { is_active: !em.is_active }).then(() => {
                          setMsg(`${em.short_name} ${!em.is_active ? "enabled" : "paused"}.`);
                          void loadAdminStudio();
                        })
                      }
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                        em.is_active ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                      }`}
                    >
                      {em.is_active ? "Active (Pause)" : "Paused (Enable)"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Fair Usage Controls */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33]">
          <Sliders className="h-4 w-4 text-[#3478F6]" /> Fair Usage Limits (ExamRank AI Pro — ₹49/mo)
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-4 text-xs">
          {(["fresh_ai_questions_limit", "regenerations_limit", "explanations_limit", "bank_practice_limit"] as const).map((field) => (
            <div key={field}>
              <label className="block font-semibold text-slate-500">{field}</label>
              <input
                type="number"
                value={fairDraft[field]}
                onChange={(e) => setFairDraft((p) => ({ ...p, [field]: Number(e.target.value) || 0 }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            void adminUpdateFairUsage(fairDraft).then(() => {
              setMsg("Fair-usage limits updated cleanly.");
              void loadAdminStudio();
            })
          }
          className="mt-3 rounded-xl bg-[#101B33] px-4 py-2 text-xs font-semibold text-white"
        >
          Save Fair Usage Allowances
        </button>
      </section>

      {/* Examination Patterns Verification Queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33]">
          <ShieldCheck className="h-4 w-4 text-[#16A36A]" /> Examination Pattern Verification ({patterns.length})
        </h2>
        <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto">
          {patterns.map((pat) => (
            <div key={pat.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs">
              <div>
                <div className="font-bold text-[#101B33]">
                  {pat.examination_code.toUpperCase()} ({pat.exam_year}) — {pat.verification_status}
                </div>
                <div className="text-slate-500">
                  {pat.total_questions} Qs · {pat.duration_minutes} mins · {pat.maximum_marks} marks
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  placeholder="Official bulletin URL..."
                  value={sourceUrlDraft[pat.id] || ""}
                  onChange={(e) => setSourceUrlDraft((p) => ({ ...p, [pat.id]: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    void adminVerifyPattern(pat.id, {
                      verification_status: "verified",
                      official_source_urls: sourceUrlDraft[pat.id] ? [sourceUrlDraft[pat.id]] : pat.official_source_urls || [],
                    })
                      .then(() => {
                        setMsg(`Verified ${pat.examination_code} (${pat.exam_year}).`);
                        void loadAdminStudio();
                      })
                      .catch((err) => setMsg(err instanceof Error ? err.message : "URL source required to verify."))
                  }
                  className="rounded-lg bg-[#16A36A] px-2.5 py-1 font-semibold text-white"
                >
                  Verify
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void adminVerifyPattern(pat.id, {
                      verification_status: "disabled",
                      official_source_urls: pat.official_source_urls || [],
                    }).then(() => void loadAdminStudio())
                  }
                  className="rounded-lg border border-red-200 px-2.5 py-1 font-semibold text-red-700"
                >
                  Disable
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Flagged Questions & Open Defect Reports */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33]">
          <FileWarning className="h-4 w-4 text-amber-600" /> Question Review Queue ({queue.questions.length}) &amp; Open Reports ({queue.open_reports.length})
        </h2>
        <div className="mt-3 space-y-3">
          {queue.questions.map((q) => (
            <div key={q.id} className="rounded-xl border border-slate-200 p-3 text-xs">
              <div className="font-semibold text-[#3478F6]">{q.examination_code} · {q.subject_name} · #{q.id}</div>
              <div className="mt-1"><MathText text={q.question_text} /></div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => void adminReviewQuestion(q.id, "validated", "Approved in Admin").then(() => void loadAdminStudio())}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] px-2.5 py-1 font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => void adminReviewQuestion(q.id, "rejected", "Rejected in Admin").then(() => void loadAdminStudio())}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
          {queue.open_reports.map((rep) => (
            <div key={rep.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs">
              <div>
                <strong>Report #{rep.id} (Q#{rep.question_id}):</strong> {rep.reason}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void adminResolveReport(rep.id, true, "Confirmed & allowance restored").then(() => void loadAdminStudio())}
                  className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white"
                >
                  Confirm Defect (+Credit)
                </button>
                <button
                  type="button"
                  onClick={() => void adminResolveReport(rep.id, false, "Dismissed").then(() => void loadAdminStudio())}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Registered Students & Audit Trail */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33]">
          <Users className="h-4 w-4 text-[#3478F6]" /> Student Accounts ({(overview?.users || []).length})
        </h2>
        <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto text-xs">
          {(overview?.users || []).map((u) => (
            <div key={u.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span>#{u.id} · {u.email} ({u.auth_provider})</span>
              <button
                type="button"
                onClick={() => void adminToggleUserActive(u.id, !u.is_active).then(() => void loadAdminStudio())}
                className={`rounded px-2.5 py-1 font-semibold ${u.is_active ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
              >
                {u.is_active ? "Active (Disable)" : "Disabled (Enable)"}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
