import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/InfoPageShell";
import { buildStaticPageMetadata, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "About",
  description: `Learn how ${SITE_NAME} uses shift normalization and quantile LightGBM models to estimate exam ranks.`,
  path: "/about",
});

export default function AboutPage() {
  return (
    <InfoPageShell
      badge="Methodology"
      title={`About ${SITE_NAME}`}
      subtitle="A transparent, config-driven exam rank and percentile estimator covering India’s major competitive tests."
      lastUpdated="December 16, 2026"
    >
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          What {SITE_NAME} Does
        </h2>
        <p>
          {SITE_NAME} is a free, zero-registration Indian competitive exam analytics platform combining
          machine-learning rank estimation and deterministic college cutoff exploration. Students can
          estimate their All-India Rank, Category Rank, and Percentile for <strong>JEE Main</strong>,{" "}
          <strong>JEE Advanced</strong>, <strong>NEET UG</strong>,{" "}
          <strong>GATE (CS, ECE, EE)</strong>, <strong>CLAT UG</strong>,{" "}
          <strong>UPSC CSE Prelims</strong>, <strong>CUET UG</strong>,{" "}
          <strong>CAT</strong>, <strong>UGC NET</strong>, and <strong>SSC CGL</strong>, and match
          JEE/NEET ranks directly against verified <strong>JoSAA, CSAB Special, MCC, and NIRF</strong>{" "}
          admission cutoffs.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          How Predictions Are Calculated
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 dark:border-slate-700 dark:bg-[#16233F]">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#3478F6] dark:text-[#4F8BFF]">
              1. Shift Normalization
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              Raw subject totals are adjusted against your selected paper difficulty using
              equipercentile mapping so tougher shifts receive fair upward scaling.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 dark:border-slate-700 dark:bg-[#16233F]">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#16A36A] dark:text-emerald-400">
              2. Quantile LightGBM
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              Dedicated quantile gradient-boosted models predict Optimistic (P10), Expected (P50),
              and Conservative (P90) rank bounds alongside subject tie-breaker signals.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 dark:border-slate-700 dark:bg-[#16233F]">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#101B33] dark:text-slate-200">
              3. Category Projection
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              Expected ranks are scaled to your reservation category pool and compared against
              historical qualifying percentile cutoffs.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          Verified College Cutoffs &amp; Choice Planning
        </h2>
        <p>
          Our dedicated{" "}
          <Link href="/college-predictor" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            College Predictor
          </Link>{" "}
          matches official and predicted ranks against historical JoSAA (IITs, NITs, IIITs, GFTIs),
          CSAB Special rounds, MCC NEET UG (AIIMS, JIPMER, 15% AIQ, Central Universities, Deemed
          Universities, and Dental Colleges), and NIRF 2025 rankings &amp; median salary records. Every
          dataset carries source provenance and publication dates, and any missing tuition fee,
          placement metric, or state quota record is shown honestly as <em>Data unavailable</em>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          Free &amp; Accessible Planning
        </h2>
        <p>
          Every calculator on {SITE_NAME} is free to use without sign-up. Please review our{" "}
          <Link href="/disclaimer" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            Disclaimer
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy-policy"
            className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]"
          >
            Privacy Policy
          </Link>{" "}
          for usage details, or reach out via{" "}
          <Link href="/contact" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            Contact
          </Link>
          .
        </p>
      </section>
    </InfoPageShell>
  );
}
