"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Award,
  BookMarked,
  BookOpenCheck,
  CheckCircle2,
  CreditCard,
  FileText,
  Layers,
  LogOut,
  Play,
  RefreshCw,
  Settings,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";

import { MathText } from "@/components/test-studio/MathText";
import {
  cancelExamSwitch,
  cancelProSubscription,
  deleteStudentAccount,
  fetchBillingHistory,
  fetchBookmarks,
  fetchMistakeNotebook,
  fetchStudentDashboard,
  fetchStudioExams,
  formatExamDisplayName,
  generateMistakeReattemptPaper,
  logoutStudent,
  scheduleExamSwitch,
  updateMistakeEntry,
  updateStudentProfile,
} from "@/lib/testStudioApi";
import type {
  BookmarkItem,
  MistakeNotebookItem,
  StudentDashboardData,
  StudioExamSummary,
  TestPaperSummary,
} from "@/lib/testStudioTypes";

type DashTab =
  | "overview"
  | "papers"
  | "analytics"
  | "mistakes"
  | "bookmarks"
  | "subscription";

export function StudentDashboardClient() {
  const router = useRouter();
  const [tab, setTab] = useState<DashTab>("overview");
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [mistakes, setMistakes] = useState<MistakeNotebookItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [billingHist, setBillingHist] = useState<{
    subscriptions: Array<{ id: number; status: string; amount_inr: number }>;
    payments: Array<{
      id: number;
      amount_inr: number;
      status: string;
      razorpay_payment_id?: string | null;
      razorpay_order_id?: string | null;
    }>;
  } | null>(null);

  const [targetRankInput, setTargetRankInput] = useState("");
  const [prefExamInput, setPrefExamInput] = useState("jee_main");
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [availableExams, setAvailableExams] = useState<StudioExamSummary[]>([]);
  const [switchTargetCode, setSwitchTargetCode] = useState("");
  const [switchConfirmed, setSwitchConfirmed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [dash, exList] = await Promise.all([
        fetchStudentDashboard(),
        fetchStudioExams().catch(() => []),
      ]);
      setData(dash);
      setAvailableExams(exList);
      setTargetRankInput(dash.profile?.target_rank ? String(dash.profile.target_rank) : "");
      setPrefExamInput(dash.profile?.preferred_exam_code || "jee_main");
      setDisplayNameInput(dash.profile?.display_name || "");
      const activeSubCode = dash.subscription?.subscribed_examination?.code;
      const firstOther = exList.find((e) => e.code !== activeSubCode)?.code || "neet_ug";
      setSwitchTargetCode(dash.subscription?.pending_examination?.code || firstOther);
      const [mList, bList, bHist] = await Promise.all([
        fetchMistakeNotebook().catch(() => []),
        fetchBookmarks().catch(() => []),
        fetchBillingHistory().catch(() => null),
      ]);
      setMistakes(mList);
      setBookmarks(bList);
      setBillingHist(bHist);
      setUnauth(false);
    } catch {
      setUnauth(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      const qTab = new URLSearchParams(window.location.search).get("tab");
      if (qTab === "subscription" || qTab === "papers" || qTab === "analytics" || qTab === "mistakes" || qTab === "bookmarks") {
        setTab(qTab);
      }
    }
    void loadAll();
  }, []);

  async function handleSaveTargets(e: React.FormEvent) {
    e.preventDefault();
    try {
      await updateStudentProfile({
        display_name: displayNameInput || undefined,
        preferred_exam_code: prefExamInput,
        target_rank: targetRankInput ? Number(targetRankInput) : undefined,
      });
      setNotice("Student goals updated cleanly.");
      await loadAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update profile.");
    }
  }

  async function handleMistakeAction(
    entryId: number,
    payload: { notes?: string; student_corrected_tag?: string; mastered?: boolean; sm2_quality?: number }
  ) {
    try {
      await updateMistakeEntry(entryId, payload);
      const updated = await fetchMistakeNotebook();
      setMistakes(updated);
    } catch {
      // ignore cleanly
    }
  }

  async function handleLaunchMistakeDrill() {
    try {
      const paper = await generateMistakeReattemptPaper(prefExamInput, 10);
      router.push(`/test-studio/attempt/${paper.public_uid}`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "No unmastered mistakes ready for drill.");
    }
  }

  async function handleCancelSubscription() {
    if (!window.confirm("Cancel monthly renewal? You will retain access until the end of your paid billing period.")) return;
    try {
      const res = await cancelProSubscription();
      setNotice(res.message);
      await loadAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not cancel subscription.");
    }
  }

  async function handleScheduleExamSwitch(e: React.FormEvent) {
    e.preventDefault();
    if (!switchTargetCode) return;
    if (!switchConfirmed) {
      setNotice("Please confirm that the examination change takes effect on your next billing period.");
      return;
    }
    try {
      const res = await scheduleExamSwitch(switchTargetCode, true);
      setNotice(res.message);
      setSwitchConfirmed(false);
      await loadAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not schedule examination switch.");
    }
  }

  async function handleCancelScheduledSwitch() {
    try {
      const res = await cancelExamSwitch();
      setNotice(res.message);
      await loadAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not cancel scheduled change.");
    }
  }

  async function handleDeleteAccount() {
    if (!window.confirm("Permanently deactivate your account and anonymize all personal information?")) return;
    try {
      await deleteStudentAccount();
      router.push("/test-studio");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not delete account.");
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-500">Loading Student Dashboard...</div>;
  }

  if (unauth || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          <h1 className="text-xl font-bold text-[#101B33] dark:text-white">Sign In Required</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Sign in with your student account to track attempted tests, Chapter Mastery, AI Mistake Notebook, and ExamRank AI Pro (₹49/mo) subscription.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/test-generator/pricing"
              className="rounded-xl bg-[#3478F6] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Sign In / Start ₹49 Plan
            </Link>
            <Link
              href="/test-studio"
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-[#101B33] dark:border-slate-700 dark:text-white"
            >
              Try Free Demo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ov = data.overview || {};
  const sub = data.subscription || {};
  const al = data.usage_allowance;
  const du = data.daily_usage;
  const subExam = sub.subscribed_examination;

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101B33] dark:text-white">
            {data.headline || `Welcome, ${data.profile?.display_name || "Student"}`}
          </h1>
          <p className="text-xs text-slate-500">
            Student: <strong>{data.profile?.display_name || "Student"}</strong> · Subscribed Exam:{" "}
            <strong className="uppercase">
              {sub.is_legacy_all_exam
                ? "Legacy All-Exam Plan"
                : subExam?.name || data.profile?.preferred_exam_code || "None selected"}
            </strong>{" "}
            ·{" "}
            {sub.active ? (
              <span className="font-semibold text-[#16A36A]">
                ExamRank AI Pro Active (₹49/mo
                {sub.current_period_end ? ` · Ends ${new Date(sub.current_period_end).toLocaleDateString()}` : ""})
              </span>
            ) : (
              <Link href="/test-generator/pricing" className="font-semibold text-[#3478F6] underline">
                Choose Your Exam &amp; Subscribe (₹49/mo)
              </Link>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/test-studio"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white"
          >
            <Layers className="h-3.5 w-3.5" /> Generate New Test
          </Link>
          <button
            type="button"
            onClick={() => void logoutStudent().then(() => router.push("/test-studio"))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-medium text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-200">
          {notice}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {[
          { id: "overview" as const, label: "Overview", icon: TrendingUp },
          { id: "papers" as const, label: `My Papers (${(data.my_papers || []).length})`, icon: FileText },
          { id: "analytics" as const, label: "Analytics & Chapters", icon: Award },
          { id: "mistakes" as const, label: `Mistake Notebook (${ov.total_mistakes_count || 0})`, icon: BookOpenCheck },
          { id: "bookmarks" as const, label: `Bookmarks (${ov.bookmarks_count || 0})`, icon: BookMarked },
          { id: "subscription" as const, label: "Plan, Goals & Settings", icon: Settings },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                  : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#111C33] dark:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total Tests Attempted", val: String(ov.total_tests_attempted ?? 0) },
              { label: "Questions Solved", val: String(ov.total_questions_solved ?? 0) },
              { label: "Average Accuracy", val: ov.average_accuracy_pct != null ? `${ov.average_accuracy_pct}%` : "No attempts yet" },
              { label: "Average Score %", val: ov.average_score_pct != null ? `${ov.average_score_pct}%` : "No attempts yet" },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111C33]">
                <div className="text-xs font-semibold text-slate-500">{card.label}</div>
                <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#101B33] dark:text-white">{card.val}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
              <h2 className="text-sm font-bold text-[#101B33] dark:text-white">Subject Strength Snapshot</h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between rounded-xl bg-emerald-50/70 p-2.5 dark:bg-emerald-950/30">
                  <dt className="font-semibold text-emerald-700">Strongest Subject</dt>
                  <dd className="font-bold">{ov.strongest_subject || "Attempt 1+ test"}</dd>
                </div>
                <div className="flex justify-between rounded-xl bg-amber-50/70 p-2.5 dark:bg-amber-950/30">
                  <dt className="font-semibold text-amber-800">Weakest Subject</dt>
                  <dd className="font-bold">{ov.weakest_subject || "None identified yet"}</dd>
                </div>
                <div className="flex justify-between rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                  <dt className="font-semibold text-slate-600">Due Mistake Reviews</dt>
                  <dd className="font-bold">{ov.mistakes_due_count ?? 0}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
              <h2 className="text-sm font-bold text-[#101B33] dark:text-white">Recommended Next Step &amp; Streak</h2>
              <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] font-bold">
                <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  Study Streak: {ov.current_streak_days ?? 0}d (Best {ov.longest_streak_days ?? 0}d)
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {ov.practiced_today_ist ? "Practiced today" : "No attempt today yet"}
                </span>
              </div>
              {data.recommended_next_test ? (
                <div className="mt-3 space-y-2.5 text-xs">
                  <p className="text-slate-600 dark:text-slate-300">
                    Focus on <strong>{data.recommended_next_test.chapter_name}</strong> ({data.recommended_next_test.reason})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/test-studio"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 font-semibold text-white"
                    >
                      <Play className="h-3.5 w-3.5" /> Practice Weak Chapter
                    </Link>
                    <Link
                      href="/daily-practice"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-[#101B33] dark:border-slate-700 dark:text-white"
                    >
                      Daily Challenge
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-2.5 text-xs">
                  <p className="text-slate-500">
                    Complete a practice test or Daily Challenge to unlock personalized weak-chapter suggestions.
                  </p>
                  <Link
                    href="/daily-practice"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-900"
                  >
                    Try Today&apos;s Daily Challenge
                  </Link>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
              <h2 className="text-sm font-bold text-[#101B33] dark:text-white">
                {subExam ? `${subExam.short_name} Daily Mock Allowance` : "Daily Test Allowance (₹49/mo)"}
              </h2>
              {sub.active && du ? (
                <div className="mt-3 space-y-2 text-xs">
                  <div className="space-y-2 rounded-xl bg-blue-50/70 p-3 dark:bg-blue-950/30">
                    <div className="font-bold text-[#101B33] dark:text-white">
                      {subExam ? subExam.short_name : "Subscribed Exam"}: {du.completed_tests}/{du.daily_limit} tests generated today
                      {du.remaining_tests === 0 ? " — daily limit reached" : ""}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/90 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          du.remaining_tests === 0 ? "bg-amber-500" : "bg-[#16A36A]"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((du.completed_tests / Math.max(1, du.daily_limit)) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      {du.remaining_tests} tests remaining today · {du.reset_label}
                    </div>
                  </div>
                  {al && (
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Monthly AI Regeneration Pool</span>
                      <span className="font-semibold">{al.regenerations_remaining}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Next billing date:{" "}
                    {sub.next_billing_at
                      ? new Date(sub.next_billing_at).toLocaleDateString()
                      : sub.current_period_end
                      ? new Date(sub.current_period_end).toLocaleDateString()
                      : "N/A"}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  Choose one competitive examination at ₹49/month to generate up to 5 personalized mock tests daily.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "papers" && (
        <div className="space-y-3">
          {(data.my_papers || []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111C33]">
              You have not generated any personal test papers yet.
            </div>
          ) : (
            (data.my_papers || []).map((p: TestPaperSummary) => (
              <div key={p.public_uid} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111C33]">
                <div>
                  <div className="text-sm font-bold text-[#101B33] dark:text-white">{p.title}</div>
                  <div className="text-xs text-slate-500">
                    {p.examination_name || formatExamDisplayName(p.examination_code)} · {p.total_questions} Qs · {p.duration_minutes} mins · Max {p.maximum_marks} marks
                  </div>
                </div>
                <Link
                  href={`/test-studio/attempt/${p.public_uid}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Play className="h-3.5 w-3.5" /> Attempt / Resume Online
                </Link>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "analytics" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="text-sm font-bold text-[#101B33] dark:text-white">Attempted Tests History</h2>
            <div className="mt-3 space-y-2.5">
              {(data.recent_attempts || []).map((att) => (
                <Link
                  key={att.attempt_id}
                  href={`/test-studio/attempt/${att.paper_uid}`}
                  className="block rounded-xl border border-slate-100 bg-[#F5F7FB] p-3 text-xs hover:border-[#3478F6] dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex justify-between font-bold">
                    <span>{att.paper_title}</span>
                    <span>{att.total_score} / {att.maximum_marks}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Accuracy: {att.accuracy_pct}%</div>
                </Link>
              ))}
              {(data.recent_attempts || []).length === 0 && (
                <p className="text-xs text-slate-500">No submitted attempts recorded yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="text-sm font-bold text-[#101B33] dark:text-white">Chapter Mastery</h2>
            <div className="mt-3 space-y-2.5">
              {(data.chapter_mastery || []).map((cm) => (
                <div key={cm.chapter_id} className="rounded-xl bg-[#F5F7FB] p-3 text-xs dark:bg-slate-900">
                  <div className="flex justify-between font-semibold">
                    <span>{cm.chapter_name}</span>
                    <span className="capitalize">{cm.mastery_level} ({cm.accuracy_pct}%)</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full ${
                        cm.accuracy_pct >= 80 ? "bg-[#16A36A]" : cm.accuracy_pct >= 55 ? "bg-amber-500" : "bg-red-500"
                      }`}
                      style={{ width: `${Math.min(100, cm.accuracy_pct)}%` }}
                    />
                  </div>
                </div>
              ))}
              {(data.chapter_mastery || []).length === 0 && (
                <p className="text-xs text-slate-500">Chapter mastery populates automatically as you submit tests.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "mistakes" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111C33]">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Incorrect answers from online mock tests appear here with SM-2 spaced repetition intervals.
            </div>
            <button
              type="button"
              onClick={handleLaunchMistakeDrill}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-4 py-2 text-xs font-semibold text-white dark:bg-[#3478F6]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Generate Mistake Revision Paper
            </button>
          </div>
          {mistakes.map((m) => (
            <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#3478F6]">
                  {m.question?.subject_name} · {m.question?.chapter_name} · Tag: {m.student_corrected_tag || m.mistake_category}
                </span>
                <span className="text-slate-500">Interval: {m.interval_days}d · Repeated {m.mistake_count}x</span>
              </div>
              <div className="mt-2 text-sm text-[#202B3C] dark:text-slate-100">
                <MathText text={m.question?.question_text || ""} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleMistakeAction(m.id, { sm2_quality: 5, mastered: !m.mastered })}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> {m.mastered ? "Mastered" : "Mark Reviewed (+Interval)"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleMistakeAction(m.id, { student_corrected_tag: "calculation_slip" })}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                >
                  Tag as Calculation Slip
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "bookmarks" && (
        <div className="space-y-3">
          {bookmarks.map((b) => (
            <div key={b.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
              <div className="text-xs font-semibold text-[#3478F6]">
                {b.question?.subject_name} · {b.question?.chapter_name}
              </div>
              <div className="mt-2 text-sm">
                <MathText text={b.question?.question_text || ""} />
              </div>
            </div>
          ))}
          {bookmarks.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111C33]">
              No bookmarked questions yet. Bookmark questions while reviewing submitted mock tests.
            </div>
          )}
        </div>
      )}

      {tab === "subscription" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSaveTargets} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33] dark:text-white">
              <Target className="h-4 w-4 text-[#3478F6]" /> Exam Goals &amp; Account Preferences
            </h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Display Name</label>
              <input
                type="text"
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Preferred Examination</label>
              <select
                value={prefExamInput}
                onChange={(e) => setPrefExamInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {availableExams.length > 0 ? (
                  availableExams.map((ex) => (
                    <option key={ex.code} value={ex.code}>
                      {ex.name}
                    </option>
                  ))
                ) : (
                  <option value={prefExamInput}>{formatExamDisplayName(prefExamInput)}</option>
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Target All-India Rank</label>
              <input
                type="number"
                value={targetRankInput}
                onChange={(e) => setTargetRankInput(e.target.value)}
                placeholder="e.g. 2500"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <button type="submit" className="rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white">
              Save Preferences
            </button>
          </form>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33] dark:text-white">
              <CreditCard className="h-4 w-4 text-[#16A36A]" /> ExamRank AI Pro (₹49/month) &amp; Exam Switching
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Active Exam:{" "}
              <strong>
                {sub.is_legacy_all_exam
                  ? "Legacy All-Exam Subscription (Preserved until period end)"
                  : subExam?.name || "No active subscription"}
              </strong>{" "}
              · Status: <strong className="uppercase">{sub.status || "none"}</strong>
              {sub.current_period_end ? ` · Period ends ${new Date(sub.current_period_end).toLocaleDateString()}` : ""}
            </p>
            {sub.legacy_migration_notice && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-200">
                {sub.legacy_migration_notice}
              </div>
            )}

            {sub.active && (
              <form onSubmit={handleScheduleExamSwitch} className="space-y-2.5 rounded-xl border border-slate-200 bg-[#F5F7FB] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="font-bold text-[#101B33] dark:text-white">
                  Schedule Examination Change (Next Billing Period)
                </div>
                {sub.pending_examination ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-2.5 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    <span>
                      Scheduled switch to <strong>{sub.pending_examination.name}</strong> after{" "}
                      {sub.current_period_end ? new Date(sub.current_period_end).toLocaleDateString() : "current period ends"}.
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelScheduledSwitch}
                      className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 font-semibold text-amber-900"
                    >
                      Cancel Scheduled Change
                    </button>
                  </div>
                ) : (
                  <p className="text-slate-600 dark:text-slate-300">
                    Your current examination remains active until{" "}
                    {sub.current_period_end ? new Date(sub.current_period_end).toLocaleDateString() : "the paid period ends"}. Selecting a new examination applies cleanly on your next billing cycle with zero duplicate charge.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <select
                    value={switchTargetCode}
                    onChange={(e) => setSwitchTargetCode(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {availableExams
                      .filter((ex) => ex.code !== subExam?.code)
                      .map((ex) => (
                        <option key={ex.code} value={ex.code}>
                          {ex.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#101B33] px-3 py-1.5 font-semibold text-white dark:bg-[#3478F6]"
                  >
                    Schedule Switch
                  </button>
                </div>
                <label className="flex items-start gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={switchConfirmed}
                    onChange={(e) => setSwitchConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I understand my current examination stays active until period end and the new exam activates upon next verified renewal.
                  </span>
                </label>
              </form>
            )}

            <div className="flex flex-wrap gap-2">
              {sub.active && !sub.cancel_at_period_end && (
                <button
                  type="button"
                  onClick={handleCancelSubscription}
                  className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800"
                >
                  Cancel Monthly Renewal
                </button>
              )}
              {!sub.active && (
                <Link
                  href="/test-generator/pricing"
                  className="rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white"
                >
                  Choose Exam &amp; Subscribe (₹49/mo)
                </Link>
              )}
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete Account &amp; Personal Data
              </button>
            </div>
            {billingHist && (billingHist.payments || []).length > 0 && (
              <div className="pt-2 text-xs">
                <div className="font-semibold text-slate-500">Purchase History</div>
                <ul className="mt-1 space-y-1">
                  {billingHist.payments.map((p) => (
                    <li key={p.id} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5 dark:bg-slate-900">
                      <span>₹{p.amount_inr} · {p.status}</span>
                      <span className="text-slate-400">{p.razorpay_payment_id || p.razorpay_order_id}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
