import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/InfoPageShell";
import { buildStaticPageMetadata, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "Privacy Policy",
  description: `Privacy Policy, advertising cookie disclosures, and data practices for ${SITE_NAME}.`,
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <InfoPageShell
      badge="Legal & Privacy"
      title="Privacy Policy"
      subtitle={`How ${SITE_NAME} handles score inputs, cookies, analytics, and third-party advertising partners.`}
      lastUpdated="December 12, 2026"
    >
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          1. Information You Enter
        </h2>
        <p>
          When you use the {SITE_NAME} calculator, your selected exam, subject marks, exam shift,
          and reservation category are sent to our prediction API solely to calculate your real-time
          percentile and rank interval. We do not require account registration, names, phone numbers,
          or email addresses to predict ranks, and we do not store personal score profiles in a
          user-tracking database. Optional countdown target dates and recent calculations remain in
          your browser&apos;s local storage only.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          2. Cookies &amp; Session Data
        </h2>
        <p>
          Public visitors can use the predictor without signing in. Only authorized site
          administrators accessing the restricted <code className="font-mono text-xs">/admin</code>{" "}
          area receive an HTTP-only session cookie strictly for administrative authentication.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          3. Google AdSense &amp; Third-Party Advertising Cookies
        </h2>
        <p>
          We may partner with Google AdSense and other third-party advertising networks to display ads
          across {SITE_NAME}:
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[#5A677D] dark:text-slate-300">
          <li>
            Third-party vendors, including Google, use cookies to serve ads based on your prior
            visits to this website or other websites on the internet.
          </li>
          <li>
            Google&apos;s use of advertising cookies enables it and its partners to serve ads to you
            based on your visit to {SITE_NAME} and/or other sites on the internet.
          </li>
          <li>
            You may opt out of personalized advertising at any time by visiting{" "}
            <a
              href="https://www.google.com/settings/ads"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]"
            >
              Google Ads Settings
            </a>
            , or manage third-party vendor cookies via{" "}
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
          4. External Links &amp; Log Files
        </h2>
        <p>
          Standard web server logs (such as anonymized IP routing headers, browser user-agent, and
          HTTP timestamps) are processed automatically by our hosting infrastructure to keep the
          service reliable and protected against abuse. Our pages may link to external resources; we
          are not responsible for the privacy practices of external sites.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          5. Policy Updates &amp; Contact
        </h2>
        <p>
          We may update this Privacy Policy as new exams, features, or advertising integrations are
          introduced. Questions regarding privacy can be shared via our{" "}
          <Link href="/contact" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            Contact page
          </Link>{" "}
          or by emailing{" "}
          <a
            href="mailto:examrankpredictor@gmail.com"
            className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]"
          >
            examrankpredictor@gmail.com
          </a>
          .
        </p>
      </section>
    </InfoPageShell>
  );
}
