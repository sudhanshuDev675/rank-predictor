import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/InfoPageShell";
import { buildStaticPageMetadata, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "Disclaimer",
  description: `Statistical modeling disclaimer and accuracy notes for ${SITE_NAME} exam estimates.`,
  path: "/disclaimer",
});

export default function DisclaimerPage() {
  return (
    <InfoPageShell
      badge="Accuracy & Terms"
      title="Statistical Estimate Disclaimer"
      subtitle="Important details about how predicted ranks, percentiles, and category cutoffs should be interpreted."
      lastUpdated="December 16, 2026"
    >
      <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
        <p className="font-semibold">
          {SITE_NAME} provides independent statistical estimates for educational planning only. It
          is not affiliated with NTA, UPSC, IIMs, SSC, Consortium of NLUs, or any official exam
          conducting body.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          1. Estimated Quantile Ranges
        </h2>
        <p>
          Actual exam ranks depend on the final number of appearing candidates, official answer-key
          revisions, tie-breaker resolution rules, multi-session normalization formulas published by
          exam authorities, and score clustering near high-density bands. For transparency, our
          engine reports an 80% confidence interval covering <strong>Optimistic (P10)</strong>,{" "}
          <strong>Expected (P50)</strong>, and <strong>Conservative (P90)</strong> outcomes rather
          than a single point guarantee.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          2. Official Results &amp; Counseling Decisions
        </h2>
        <p>
          Category qualification tags (<em>Likely Qualified</em>, <em>Borderline</em>,{" "}
          <em>Below Historical Cutoff</em>) reflect configured reference percentiles and may differ
          from final official cutoffs due to seat matrix updates, reservation rules, and exam-year
          difficulty shifts. Always verify eligibility, admissions, and counseling choices using your
          official scorecard.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          3. College Cutoff &amp; Choice List Disclaimer
        </h2>
        <p>
          Historical opening and closing ranks displayed across the{" "}
          <Link href="/college-predictor" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            College Predictor
          </Link>{" "}
          are reference benchmarks extracted from published JoSAA, CSAB, and MCC counselling rounds
          and do not guarantee seat allotment. Admission likelihood badges (<em>Safe</em>,{" "}
          <em>Moderate</em>, <em>Ambitious</em>, <em>Unlikely</em>) represent deterministic
          rank-threshold heuristics rather than calibrated probabilities, and exported counselling
          choice lists are planning aids rather than official portal submissions.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#101B33] dark:text-white">
          4. Questions or Corrections
        </h2>
        <p>
          Spot an outdated marking scheme or candidate-pool figure? Let us know through the{" "}
          <Link href="/contact" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            Contact page
          </Link>{" "}
          or review how the engine works on our{" "}
          <Link href="/about" className="font-semibold text-[#3478F6] underline dark:text-[#4F8BFF]">
            About page
          </Link>
          .
        </p>
      </section>
    </InfoPageShell>
  );
}
