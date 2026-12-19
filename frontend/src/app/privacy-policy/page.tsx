import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/InfoPageShell";
import { buildStaticPageMetadata, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "Privacy Policy",
  description: `Privacy Policy, student authentication, test data, AI processing, Razorpay billing, cookies, and children's privacy disclosures for ${SITE_NAME}.`,
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <InfoPageShell
      badge="Legal & Privacy"
      title="Privacy Policy"
      subtitle={`How ${SITE_NAME} handles rank calculator inputs, optional student accounts, AI mock test data, payments, cookies, and children's privacy.`}
      lastUpdated="December 19, 2026"
    >
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          1. Public Rank Predictors, College Predictors &amp; Free Demo
        </h2>
        <p>
          All rank predictors, college cutoffs, and the 5-question visitor demonstration paper operate
          without requiring signup, phone numbers, or OTP verification. Score inputs, response-sheet
          links/files uploaded for score evaluation, category filters, and recent browser history stay
          local to your calculation request or your own browser storage.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          2. Optional Student Accounts &amp; Authentication Data
        </h2>
        <p>
          Students who choose to register for ExamRank Test Studio or subscribe to ExamRank AI Pro
          (₹49/month per selected exam) provide only minimal account data:
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[#5A677D] dark:text-slate-300">
          <li>
            <strong>Account Credentials:</strong> Email address and securely scrypt-hashed password (or
            verified Google OAuth account identifier and display name).
          </li>
          <li>
            <strong>Study Preferences:</strong> Optional display name, preferred target exam, language
            preference (`en`/`hi`), and optional target rank/college goal.
          </li>
          <li>
            <strong>Educational Workspace Data:</strong> Generated test papers, test attempts, saved
            answers, chapter mastery, bookmarked questions, mistake notebook notes, and daily IST
            allowance counters.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          3. AI Providers &amp; Question Generation Processing
        </h2>
        <p>
          ExamRank Test Studio prioritizes verified questions stored in our reusable question bank first.
          When fresh AI generation is used (via configured providers such as Google Gemini, OpenAI, or
          Anthropic), only syllabus topics, exam patterns, and question specifications are transmitted
          to the provider. We never share student email addresses, payment details, personal attempts,
          or private account records with third-party AI model training pipelines.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          4. Payments &amp; Razorpay Processing
        </h2>
        <p>
          All paid transactions (₹49/month single-examination subscriptions) are processed securely via{" "}
          <strong>Razorpay</strong>. {SITE_NAME} never collects, views, or stores raw credit/debit card
          numbers, CVVs, or UPI PINs on our servers. We store only Razorpay order, payment, refund, and
          subscription identifiers alongside cryptographic webhook signatures needed to verify
          entitlements and maintain billing receipts.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          5. Cookies, Privacy-Conscious Product Analytics &amp; Advertising
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-[#5A677D] dark:text-slate-300">
          <li>
            <strong>Essential Session Cookies:</strong> Signed HTTP-only cookies authenticate signed-in
            students (<code className="font-mono text-xs">ts_student_session</code>) and site
            administrators strictly on protected dashboards.
          </li>
          <li>
            <strong>Aggregate Funnel Analytics:</strong> We record strictly PII-free aggregate counts for
            demo starts, demo completions, daily challenge submissions, checkout starts, verified
            payments, renewals, and cancellations without storing personal emails, IP addresses, or
            cross-site tracking profiles.
          </li>
          <li>
            <strong>Google AdSense &amp; Third-Party Vendors:</strong> Public pages may partner with
            Google AdSense to display advertisements. Vendors including Google use cookies to serve ads
            based on prior visits. You may manage or opt out of personalized ads at{" "}
            <a
              href="https://www.google.com/settings/ads"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]"
            >
              Google Ads Settings
            </a>{" "}
            or{" "}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]"
            >
              aboutads.info
            </a>
            .
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          6. Children&apos;s Privacy &amp; Indian Data Protection (DPDP Act)
        </h2>
        <p>
          Because competitive examination aspirants in India include learners under 18 years of age
          (especially NEET UG, JEE, and CUET aspirants), our registration workflow requires students who
          identify as under 18 to obtain and confirm verifiable parent/guardian review before creating
          a student account. Signed-in students may delete and permanently anonymize their account
          data anytime inside their Student Dashboard settings, which immediately removes personal
          identifiers and terminates active renewals.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          7. Data Retention &amp; Contact
        </h2>
        <p>
          Standard web hosting access logs are retained temporarily for security, rate limiting, and
          uptime diagnostics. Payment and tax ledger references may be retained where legally required.
          Review our{" "}
          <Link href="/subscription-terms" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            Subscription Terms &amp; Refund Policy
          </Link>{" "}
          or reach our grievance &amp; privacy contact at{" "}
          <a
            href="mailto:examrankpredictor@gmail.com"
            className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]"
          >
            examrankpredictor@gmail.com
          </a>{" "}
          or via our{" "}
          <Link href="/contact" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            Contact page
          </Link>
          .
        </p>
      </section>
    </InfoPageShell>
  );
}
