import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/InfoPageShell";
import { buildStaticPageMetadata, DAILY_MOCK_TEST_LIMIT, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "Subscription Terms, Cancellation & Refund Policy",
  description: `Transparent pricing, ₹49/month single-examination rules, ${DAILY_MOCK_TEST_LIMIT} daily tests IST reset, cancellation and Razorpay refund policy for ${SITE_NAME}.`,
  path: "/subscription-terms",
});

export default function SubscriptionTermsPage() {
  return (
    <InfoPageShell
      badge="Billing & Terms"
      title="Subscription Terms, Cancellation & Refund Policy"
      subtitle={`Clear billing rules for ExamRank AI Pro (₹49/month per selected examination) on ${SITE_NAME}.`}
      lastUpdated="December 19, 2026"
    >
      <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-[#101B33] dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-100">
        <p className="text-sm font-semibold">
          Summary: <strong>₹49/month (INR)</strong> unlocks <strong>ONE chosen examination</strong>{" "}
          with up to <strong>{DAILY_MOCK_TEST_LIMIT} newly generated mock tests per day</strong> (resets at 00:00 IST,
          zero carry-forward). All rank predictors, college predictors, and the 5-question demo remain{" "}
          <strong>100% free</strong> without subscription.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          1. Single-Examination Subscription Structure
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-[#5A677D] dark:text-slate-300">
          <li>
            <strong>One Plan Only:</strong> ExamRank AI Pro is billed at a flat ₹49 per 30-day monthly
            period per selected exam. We do not offer Basic, Premium, Teacher, Institute, or Enterprise
            tiers.
          </li>
          <li>
            <strong>One Active Exam at a Time:</strong> A student account may hold only one active
            examination subscription at any time. Subscribing to one exam unlocks chapter-wise,
            topic-wise, subject-wise, full-syllabus, revision, and weak-chapter mock generation,
            detailed solutions, answer keys, A4 printable PDFs, analytics, and your Mistake Notebook
            exclusively for that exam.
          </li>
          <li>
            <strong>Daily Allowance &amp; Midnight IST Reset:</strong> Active subscribers may generate up
            to <strong>{DAILY_MOCK_TEST_LIMIT} new mock tests per day</strong> based on Indian Standard Time (Asia/Kolkata).
            Unused daily slots expire at 00:00 IST and do not carry forward.
          </li>
          <li>
            <strong>Non-Deducting Actions:</strong> Re-viewing previously generated papers, attempting or
            reattempting saved papers online, downloading existing PDFs, reviewing answer keys and
            analytics, failed generation attempts, and replacements for confirmed defective questions do{" "}
            <strong>not</strong> count against your {DAILY_MOCK_TEST_LIMIT}/day quota.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          2. Fair Usage &amp; Legacy Subscriber Migration
        </h2>
        <p>
          To keep quality high at ₹49/month, our platform prioritizes verified questions in our curated
          question bank first and applies per-subscriber monthly guardrails for fresh AI question
          generation and individual question swaps. When verified questions are temporarily scarce or a
          budget limit triggers, failed requests immediately restore your reserved daily slot. Subscribers
          who purchased an earlier all-exam pass retain their purchased access through the end of that
          active billing period before selecting a single examination at renewal.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          3. Examination Switching Policy
        </h2>
        <p>
          You cannot repeatedly switch between examinations during an active 30-day period. Instead, you
          can schedule an examination change anytime inside your{" "}
          <Link href="/test-studio/dashboard" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            Student Dashboard
          </Link>
          . Your current exam stays active until the paid billing period ends, and your newly chosen
          examination activates cleanly upon the next verified renewal without duplicate billing. You may
          cancel a pending switch at any point before renewal.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          4. Cancellation Policy
        </h2>
        <p>
          You can cancel automatic monthly renewal anytime from your Student Dashboard with one click.
          Cancellation stops future charges immediately while preserving full access to your subscribed
          examination until the final timestamp of your current paid billing period. Once expired, new
          test generation pauses while historical papers, submitted results, and saved personal notes
          remain preserved.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          5. Refund Policy (Razorpay)
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-[#5A677D] dark:text-slate-300">
          <li>
            <strong>Duplicate or Accidental Double Charges:</strong> Any verified duplicate Razorpay
            charge for the same period is eligible for a 100% refund upon review.
          </li>
          <li>
            <strong>Technical Non-Delivery:</strong> If a verified ₹49 payment fails to activate access
            and cannot be resolved within 48 hours of contacting support, a full refund will be issued
            back to the original Razorpay payment method within 5–7 business days.
          </li>
          <li>
            <strong>Defective Question Reporting:</strong> Reported defective questions confirmed by
            review automatically issue a replacement allowance at zero extra cost.
          </li>
          <li>
            <strong>How to Request Support:</strong> Email{" "}
            <a
              href="mailto:examrankpredictor@gmail.com"
              className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]"
            >
              examrankpredictor@gmail.com
            </a>{" "}
            with your registered account email and Razorpay payment/order reference ID.
          </li>
        </ul>
      </section>
    </InfoPageShell>
  );
}
