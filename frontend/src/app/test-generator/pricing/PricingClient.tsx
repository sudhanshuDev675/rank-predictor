"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, ShieldCheck, Sparkles, UserCheck } from "lucide-react";

import {
  createProCheckout,
  fetchCurrentStudent,
  fetchPricingPlan,
  loginStudent,
  signupStudent,
  verifyProPayment,
  type StudentSessionData,
} from "@/lib/testStudioApi";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function PricingClientPage() {
  const [session, setSession] = useState<StudentSessionData | null>(null);
  const [features, setFeatures] = useState<string[]>([]);
  const [terms, setTerms] = useState<string>("");
  const [authTab, setAuthTab] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dpdpConsent, setDpdpConsent] = useState(true);
  const [isMinor, setIsMinor] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function refreshSession() {
    const me = await fetchCurrentStudent().catch(() => null);
    setSession(me);
  }

  useEffect(() => {
    void refreshSession();
    fetchPricingPlan()
      .then((res) => {
        if (res.plans[0]) {
          setFeatures(res.plans[0].features);
          setTerms(res.plans[0].terms);
        }
      })
      .catch(() => undefined);
  }, []);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const me =
        authTab === "signup"
          ? await signupStudent({
              email,
              password,
              display_name: displayName || undefined,
              dpdp_consent: dpdpConsent,
              is_minor: isMinor,
              guardian_consent: guardianConsent,
            })
          : await loginStudent({ email, password });
      setSession({ ...me, authenticated: true });
      setNotice({ type: "ok", text: "Signed in cleanly! You can now start ExamRank AI Pro (₹49/month)." });
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Authentication failed." });
    } finally {
      setBusy(false);
    }
  }

  async function handleStartProCheckout() {
    setBusy(true);
    setNotice(null);
    try {
      const order = await createProCheckout("order");
      if (window.Razorpay && order.gateway_mode !== "test_stub" && order.razorpay_order_id) {
        const rzp = new window.Razorpay({
          key: order.razorpay_key_id,
          amount: order.amount_paise,
          currency: order.currency,
          name: "ExamRankPredictor",
          description: "ExamRank AI Pro — Monthly Plan (₹49/month)",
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
            });
            await refreshSession();
            setNotice({ type: "ok", text: "ExamRank AI Pro (₹49/month) activated cleanly across all 12+ exams!" });
          },
        });
        rzp.open();
      } else {
        setNotice({
          type: "ok",
          text: `Checkout order ${order.razorpay_order_id} created cleanly (Gateway mode: ${order.gateway_mode}). Configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in environment variables for interactive Razorpay modal checkout.`,
        });
      }
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Could not initiate Razorpay checkout." });
    } finally {
      setBusy(false);
    }
  }

  const isSubscribed = Boolean(session?.subscription?.active);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#3478F6] dark:bg-blue-950/50 dark:text-blue-300">
          <Sparkles className="h-3.5 w-3.5" /> Simple Student-First Pricing
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#101B33] sm:text-4xl dark:text-white">
          ExamRank AI Pro — ₹49/month
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-[#5A677D] dark:text-slate-300">
          One transparent monthly plan covering every supported Indian competitive examination. Rank predictors and college predictors remain completely free without login.
        </p>
      </div>

      {notice && (
        <div
          className={`mt-6 rounded-xl border p-3.5 text-sm ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border-2 border-[#3478F6] bg-white p-6 shadow-sm dark:bg-[#111C33]">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-xl font-bold text-[#101B33] dark:text-white">ExamRank AI Pro</h2>
              <p className="text-xs text-slate-500">All 12+ Exams Included · Student Plan</p>
            </div>
            <div className="text-right">
              <span className="text-3xl font-extrabold text-[#101B33] dark:text-white">₹49</span>
              <span className="text-xs font-medium text-slate-500">/month (INR)</span>
            </div>
          </div>

          <ul className="mt-5 space-y-2.5 text-sm text-[#202B3C] dark:text-slate-200">
            {(features.length
              ? features
              : [
                  "All 12+ exams (JEE, NEET, GATE CS/ECE/EE, CAT, CLAT, UPSC, CUET, UGC NET, SSC CGL)",
                  "Chapter-wise, Subject-wise & Full Syllabus Mock Tests",
                  "Answer Keys, Detailed Solutions & A4 Printable PDFs",
                  "Online CBT Mock Engine, Analytics & Mistake Notebook",
                  "Rank & College Predictor Integration",
                ]
            ).map((feat) => (
              <li key={feat} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 space-y-2.5">
            {isSubscribed ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
                Your ExamRank AI Pro plan is active! Visit your{" "}
                <Link href="/test-studio/dashboard" className="underline">
                  Student Dashboard
                </Link>{" "}
                or open{" "}
                <Link href="/test-studio" className="underline">
                  Test Studio
                </Link>
                .
              </div>
            ) : session?.authenticated ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleStartProCheckout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3478F6] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-600 disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4" />
                {busy ? "Creating Order..." : "Start Practicing for ₹49/month"}
              </button>
            ) : (
              <div className="rounded-xl bg-slate-50 p-3 text-center text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                Sign in or create a free student account on the right to activate ₹49/month.
              </div>
            )}

            <Link
              href="/test-studio"
              className="flex w-full items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-[#101B33] hover:bg-slate-50 dark:border-slate-700 dark:text-white"
            >
              Try Free Demonstration Paper First (No Signup)
            </Link>
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
            {terms ||
              "Billed at ₹49/month (INR, including applicable gateway charges). Renews monthly until cancelled. Cancel anytime; access continues through the end of your current paid billing period."}
          </p>
        </section>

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
