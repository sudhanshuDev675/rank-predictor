"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";

import { ExamIcon } from "@/components/ExamIcon";
import {
  createProCheckout,
  fetchCurrentStudent,
  fetchPricingPlan,
  formatExamDisplayName,
  loginStudent,
  scheduleExamSwitch,
  signupStudent,
  verifyProPayment,
  type StudentSessionData,
} from "@/lib/testStudioApi";
import type { ExamSubscriptionCard } from "@/lib/testStudioTypes";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function PricingClientPage() {
  const [session, setSession] = useState<StudentSessionData | null>(null);
  const [headline, setHeadline] = useState("Your Exam. Your AI Preparation. Just ₹49/month.");
  const [subheading, setSubheading] = useState(
    "Choose your competitive examination and generate up to 10 personalized mock tests every day."
  );
  const [examCards, setExamCards] = useState<ExamSubscriptionCard[]>([]);
  const [features, setFeatures] = useState<string[]>([]);
  const [terms, setTerms] = useState<string>("");
  const [selectedExamCode, setSelectedExamCode] = useState<string>("jee_main");
  const [confirmExamChecked, setConfirmExamChecked] = useState<boolean>(false);

  const [authTab, setAuthTab] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [isMinor, setIsMinor] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function refreshSession() {
    const me = await fetchCurrentStudent().catch(() => null);
    setSession(me);
    if (me?.subscription?.subscribed_examination?.code) {
      setSelectedExamCode(me.subscription.subscribed_examination.code);
    }
  }

  useEffect(() => {
    const urlExam =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("exam") : null;
    if (urlExam) setSelectedExamCode(urlExam);

    void refreshSession();
    fetchPricingPlan()
      .then((res) => {
        if (res.headline) setHeadline(res.headline);
        if (res.subheading) setSubheading(res.subheading);
        if (Array.isArray(res.exam_cards) && res.exam_cards.length > 0) {
          setExamCards(res.exam_cards);
          if (!urlExam) {
            setSelectedExamCode((prev) =>
              res.exam_cards.some((c) => c.examination_code === prev)
                ? prev
                : res.exam_cards[0].examination_code
            );
          }
        }
        if (res.plans[0]) {
          setFeatures(res.plans[0].features);
          setTerms(res.plans[0].terms);
        }
      })
      .catch(() => undefined);
  }, []);

  const selectedCard = useMemo(
    () => examCards.find((c) => c.examination_code === selectedExamCode) ?? examCards[0] ?? null,
    [examCards, selectedExamCode]
  );

  const isSubscribed = Boolean(session?.subscription?.active);
  const activeSubExamCode = session?.subscription?.subscribed_examination?.code ?? null;
  const activeSubExamName = session?.subscription?.subscribed_examination?.name ?? null;
  const isLegacyAllExam = Boolean(session?.subscription?.is_legacy_all_exam);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (authTab === "signup") {
      if (!dpdpConsent) {
        setNotice({
          type: "err",
          text: "Please review and tick the Privacy Policy consent box before creating an account.",
        });
        return;
      }
      if (isMinor && !guardianConsent) {
        setNotice({
          type: "err",
          text: "Please confirm parent/guardian approval before creating an account for a student under 18.",
        });
        return;
      }
    }
    setBusy(true);
    setNotice(null);
    try {
      const me =
        authTab === "signup"
          ? await signupStudent({
              email,
              password,
              display_name: displayName || undefined,
              preferred_exam_code: selectedExamCode,
              dpdp_consent: dpdpConsent,
              is_minor: isMinor,
              guardian_consent: guardianConsent,
            })
          : await loginStudent({ email, password });
      setSession({ ...me, authenticated: true });
      setNotice({
        type: "ok",
        text: `Signed in cleanly! Confirm ${selectedCard?.name || selectedExamCode.toUpperCase()} below to activate ₹49/month.`,
      });
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Authentication failed." });
    } finally {
      setBusy(false);
    }
  }

  async function handleStartProCheckout() {
    if (!selectedCard) return;
    if (!confirmExamChecked) {
      setNotice({
        type: "err",
        text: `Please tick the confirmation checkbox verifying that your ₹49/month subscription applies only to ${selectedCard.name}.`,
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const order = await createProCheckout(selectedCard.examination_code, confirmExamChecked, "order");
      if (window.Razorpay && order.gateway_mode !== "test_stub" && order.razorpay_order_id) {
        const rzp = new window.Razorpay({
          key: order.razorpay_key_id,
          amount: order.amount_paise,
          currency: order.currency,
          name: "ExamRankPredictor",
          description: `${order.examination_name} AI Pro — ₹49/month (10 tests/day)`,
          order_id: order.razorpay_order_id,
          handler: async (resp: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            await verifyProPayment({
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_signature: resp.razorpay_signature,
              examination_code: order.examination_code,
            });
            await refreshSession();
            setNotice({
              type: "ok",
              text: `${order.examination_name} AI Pro (₹49/month · ${order.daily_test_limit} mock tests/day) activated cleanly!`,
            });
          },
        });
        rzp.open();
      } else {
        setNotice({
          type: "ok",
          text: `Checkout reservation initialized for ${order.examination_name} (Ref: ${order.razorpay_order_id}). Sandbox payment mode is active while merchant payment settlement keys are pending activation.`,
        });
      }
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Could not initiate Razorpay checkout." });
    } finally {
      setBusy(false);
    }
  }

  async function handleScheduleSwitch(targetCode: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await scheduleExamSwitch(targetCode, true);
      await refreshSession();
      setNotice({ type: "ok", text: res.message });
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Could not schedule examination change." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      {/* Hero Header */}
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#3478F6] dark:bg-blue-950/50 dark:text-blue-300">
          <Sparkles className="h-3.5 w-3.5" /> One Exam · One Affordable Subscription · 10 Mock Tests Daily
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#101B33] sm:text-4xl dark:text-white">
          {headline}
        </h1>
        <p className="mx-auto mt-2.5 max-w-2xl text-sm text-[#5A677D] dark:text-slate-300">
          {subheading} Every ₹49 monthly plan unlocks one chosen examination cleanly. Free rank predictors &amp; college predictors stay free without signup.
        </p>
      </div>

      {notice && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Active Subscription Banner & Policy Alert */}
      {isSubscribed && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900/40 dark:bg-emerald-950/25">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#16A36A]">
                <CheckCircle2 className="h-4 w-4" /> Active Subscription
              </div>
              <h2 className="mt-1 text-lg font-extrabold text-[#101B33] dark:text-white">
                {isLegacyAllExam
                  ? "Legacy All-Exam Access Preserved Through Billing Period"
                  : `${activeSubExamName || "Subscribed Exam"} AI Pro — ₹49/month`}
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {session?.subscription?.legacy_migration_notice ||
                  "One active examination subscription is permitted per student. To switch exams, schedule a change for your next billing period without double charging."}
              </p>
              {session?.subscription?.pending_examination && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Scheduled next cycle: {session.subscription.pending_examination.name}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/test-studio/dashboard"
                className="rounded-xl bg-[#101B33] px-4 py-2 text-xs font-semibold text-white dark:bg-[#3478F6]"
              >
                Open Student Dashboard
              </Link>
              <Link
                href="/test-studio"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                Open AI Test Studio
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Step 1: Responsive Examination Subscription Selection Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-[#101B33] dark:text-white">
              1. Choose Your Examination (₹49/month · {selectedCard?.daily_test_limit ?? 10} Tests/Day)
            </h2>
            <p className="text-xs text-slate-500">
              Select exactly one competitive examination to unlock personalized mock tests, solutions, analytics, and A4 PDFs.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {examCards.length || 12} Supported Competitive Exams
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {examCards.map((card) => {
            const isSelected = selectedCard?.examination_code === card.examination_code;
            const isCurrentActiveExam =
              isSubscribed && !isLegacyAllExam && activeSubExamCode === card.examination_code;
            const isLockedOtherExam =
              isSubscribed && !isLegacyAllExam && activeSubExamCode !== card.examination_code;

            return (
              <div
                key={card.examination_code}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                  isCurrentActiveExam
                    ? "border-2 border-[#16A36A] bg-emerald-50/40 shadow-sm dark:bg-emerald-950/20"
                    : isSelected
                    ? "border-2 border-[#3478F6] bg-white shadow-md dark:bg-[#111C33]"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#111C33]"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#3478F6] dark:bg-blue-950/60 dark:text-blue-300">
                        <ExamIcon
                          shortName={card.short_name}
                          conductingBody={card.conducting_body}
                          description={card.description}
                          className="h-4.5 w-4.5"
                        />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-[#101B33] dark:text-white">{card.name}</h3>
                        <p className="text-[11px] text-slate-500">{card.conducting_body}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-extrabold text-[#101B33] dark:text-white">
                        ₹{card.amount_inr}
                      </div>
                      <div className="text-[10px] font-medium text-slate-500">/month</div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                    {card.description}
                  </p>

                  {card.subjects.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {card.subjects.slice(0, 4).map((s, idx) => {
                        const subjLabel = typeof s === "string" ? s : s.name;
                        const subjKey = typeof s === "string" ? `${s}-${idx}` : `${s.code}-${idx}`;
                        return (
                          <span
                            key={subjKey}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {subjLabel}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <ul className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-[#202B3C] dark:border-slate-800 dark:text-slate-300">
                    <li className="flex items-center gap-1.5 font-semibold text-[#16A36A]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      {card.daily_test_limit} mock tests per day (IST midnight reset)
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3478F6]" />
                      Chapter-wise, Subject-wise &amp; Full Mock Tests
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3478F6]" />
                      Solutions, Answer Keys, Analytics &amp; A4 PDFs
                    </li>
                  </ul>
                </div>

                <div className="mt-4 pt-2">
                  {isCurrentActiveExam ? (
                    <Link
                      href={`/test-studio?exam=${encodeURIComponent(card.examination_code)}`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#16A36A] px-3 py-2 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Active Subscription · Open Studio
                    </Link>
                  ) : isLockedOtherExam ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleScheduleSwitch(card.examination_code)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#101B33] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Lock className="h-3.5 w-3.5 text-amber-600" /> Schedule Change for Next Cycle
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExamCode(card.examination_code);
                        setNotice(null);
                        const el = document.getElementById("checkout-confirmation");
                        el?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                        isSelected
                          ? "bg-[#3478F6] text-white"
                          : "bg-[#101B33] text-white hover:bg-[#1b2b4f] dark:bg-slate-800 dark:hover:bg-[#3478F6]"
                      }`}
                    >
                      {isSelected ? "Selected for Checkout" : `Subscribe ${card.short_name} — ₹49/mo`}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 2: Explicit Confirmation Screen + Auth Panel */}
      <div id="checkout-confirmation" className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border-2 border-[#3478F6] bg-white p-6 shadow-sm dark:bg-[#111C33]">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#3478F6]">
                2. Confirm Examination Selection
              </span>
              <h2 className="mt-1 text-xl font-extrabold text-[#101B33] dark:text-white">
                {selectedCard ? `${selectedCard.name} — ExamRank AI Pro` : "ExamRank AI Pro"}
              </h2>
              <p className="text-xs text-slate-500">Single-Exam Student Subscription · Only 1 active exam allowed</p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-3xl font-extrabold text-[#101B33] dark:text-white">₹49</span>
              <span className="text-xs font-medium text-slate-500">/month</span>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-[#F5F7FB] p-3.5 text-xs space-y-1.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex justify-between">
              <span className="text-slate-500">Selected Exam:</span>
              <strong className="text-[#101B33] dark:text-white">
                {selectedCard?.name || formatExamDisplayName(selectedExamCode)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Daily Mock Test Allowance:</span>
              <strong className="text-[#16A36A]">{selectedCard?.daily_test_limit ?? 10} tests/day (IST reset)</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Billing Cycle:</span>
              <strong>Monthly (₹49/month INR)</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Other Exams Included:</span>
              <strong>No (Free predictors &amp; 5-Q Demo stay free)</strong>
            </div>
          </div>

          <ul className="mt-4 space-y-2 text-xs text-[#202B3C] dark:text-slate-200">
            {(features.length
              ? features
              : [
                  "Up to 10 newly generated AI + Question Bank mock tests per day for your selected exam",
                  "Chapter-wise, Topic-wise, Subject-wise & Full Syllabus Mock Tests",
                  "Verified Answer Keys, Detailed Solutions & A4 Printable PDFs",
                  "Online CBT Mock Engine, Analytics & Mistake Notebook",
                  "Daily allowance resets at 00:00 IST (unused tests do not carry forward)",
                ]
            ).map((feat) => (
              <li key={feat} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A]" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800">
            <p>
              <strong>Switching Policy:</strong> You cannot switch examinations mid-cycle. You can schedule an examination switch for your next billing period anytime from Student Dashboard.
            </p>
            <p>
              <strong>Cancellation Policy:</strong> Cancel anytime; access for your subscribed exam continues until your paid period ends.
            </p>
            <p>{terms}</p>
          </div>

          <div className="mt-5 space-y-2.5">
            {isSubscribed ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200">
                Active subscription detected ({isLegacyAllExam ? "Legacy Plan" : activeSubExamName}). Manage or schedule an exam change in{" "}
                <Link href="/test-studio/dashboard" className="underline">
                  Student Dashboard
                </Link>
                .
              </div>
            ) : session?.authenticated ? (
              <>
                <label className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-[#101B33] dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={confirmExamChecked}
                    onChange={(e) => setConfirmExamChecked(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm my ₹49/month subscription unlocks{" "}
                    <strong>{selectedCard?.name || formatExamDisplayName(selectedExamCode)}</strong> only (up to{" "}
                    {selectedCard?.daily_test_limit ?? 10} newly generated mock tests/day, resetting at midnight IST), and I accept the{" "}
                    <Link href="/subscription-terms" className="font-semibold text-[#3478F6] underline">
                      Subscription Terms &amp; Refund Policy
                    </Link>
                    .
                  </span>
                </label>
                <button
                  type="button"
                  disabled={busy || !selectedCard}
                  onClick={handleStartProCheckout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3478F6] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-600 disabled:opacity-60"
                >
                  <CreditCard className="h-4 w-4" />
                  {busy
                    ? "Initializing Secure Checkout..."
                    : `Pay ₹49/month for ${selectedCard?.short_name || formatExamDisplayName(selectedExamCode)}`}
                </button>
              </>
            ) : (
              <div className="rounded-xl bg-slate-50 p-3 text-center text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                Sign in or create a free student account on the right to pay ₹49/month for{" "}
                <strong>{selectedCard?.short_name || formatExamDisplayName(selectedExamCode)}</strong>.
              </div>
            )}

            <Link
              href="/test-studio"
              className="flex w-full items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-[#101B33] hover:bg-slate-50 dark:border-slate-700 dark:text-white"
            >
              Try Free 5-Question Demonstration First (No Signup)
            </Link>
          </div>
        </section>

        {/* Auth Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          {session?.authenticated && session.user ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#16A36A]">
                <UserCheck className="h-5 w-5" />
                <h2 className="text-lg font-bold text-[#101B33] dark:text-white">Signed In as Student</h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Account: <strong>{session.user.email}</strong>
              </p>
              {session.daily_usage && (
                <div className="rounded-xl border border-slate-200 bg-[#F5F7FB] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="font-bold text-[#101B33] dark:text-white">
                    {activeSubExamName || "Subscribed Exam"} Daily Allowance: {session.daily_usage.completed_tests}/
                    {session.daily_usage.daily_limit} tests generated today
                  </div>
                  <div className="mt-0.5 text-slate-500">
                    {session.daily_usage.remaining_tests} tests remaining · {session.daily_usage.reset_label}
                  </div>
                </div>
              )}
              <Link
                href="/test-studio/dashboard"
                className="inline-flex rounded-xl bg-[#101B33] px-4 py-2.5 text-xs font-semibold text-white"
              >
                Open Student Dashboard
              </Link>
            </div>
          ) : (
            <div>
              <div className="mb-4 flex gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAuthTab("signup")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                    authTab === "signup" ? "bg-[#101B33] text-white" : "text-slate-500"
                  }`}
                >
                  Create Student Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab("login")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                    authTab === "login" ? "bg-[#101B33] text-white" : "text-slate-500"
                  }`}
                >
                  Sign In
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                {authTab === "signup" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your first name"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                {authTab === "signup" && (
                  <div className="space-y-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={dpdpConsent}
                        onChange={(e) => setDpdpConsent(e.target.checked)}
                      />
                      <span>
                        I agree to minimal educational data storage per the{" "}
                        <Link href="/privacy-policy" className="text-[#3478F6] underline">
                          Privacy Policy
                        </Link>
                        . We never sell student data or train unrelated AI models on private attempts.
                      </span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isMinor}
                        onChange={(e) => setIsMinor(e.target.checked)}
                      />
                      <span>I am under 18 years old</span>
                    </label>
                    {isMinor && (
                      <label className="flex items-center gap-2 pl-5 font-medium text-[#101B33] dark:text-white">
                        <input
                          type="checkbox"
                          checked={guardianConsent}
                          onChange={(e) => setGuardianConsent(e.target.checked)}
                        />
                        <span>Parent/guardian has reviewed and approved my account setup.</span>
                      </label>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#101B33] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-[#3478F6]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {authTab === "signup" ? "Create Free Student Account" : "Sign In"}
                </button>
              </form>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
