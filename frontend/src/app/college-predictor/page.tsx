import type { Metadata } from "next";

import { CollegePredictorPageShell } from "@/components/CollegePredictorPageShell";

export const metadata: Metadata = {
  title: "College Predictor 2027 – JEE Main, JEE Advanced & NEET UG",
  description:
    "Free JEE Main, JEE Advanced IIT, and NEET UG college predictor powered by official JoSAA, CSAB, MCC, and NIRF historical opening and closing ranks. No signup required.",
  alternates: { canonical: "/college-predictor" },
  openGraph: {
    title: "College Predictor 2027 – JEE Main, JEE Advanced & NEET UG",
    description:
      "Compare Safe, Moderate, and Ambitious colleges across IITs, NITs, IIITs, GFTIs, AIIMS, JIPMER, and Government Medical Colleges using verified historical cutoffs.",
    url: "/college-predictor",
  },
};

export default function CollegePredictorHubPage() {
  return (
    <CollegePredictorPageShell
      defaultExam="jee_main"
      lockExam={false}
      canonicalPath="/college-predictor"
      badgeText="Multi-Exam College Predictor"
      h1="College Predictor 2027 — JEE Main, JEE Advanced & NEET UG"
      lead="Discover Safe, Moderate, and Ambitious B.Tech, MBBS, and BDS options using verified historical opening and closing ranks from JoSAA, CSAB Special, and MCC official counselling rounds."
      highlights={[
        "No Login or Phone Number Required",
        "Official JoSAA, CSAB & MCC Cutoffs",
        "Category, Quota & Seat Pool Aware",
        "Choice List CSV & PDF Export",
      ]}
      faqs={[
        {
          question: "How are Safe, Moderate, and Ambitious admission bands calculated?",
          answer:
            "Every prediction compares your applicable rank (CRL or Category Rank, depending on the counselling authority) against multi-year official opening and closing cutoffs for your exact quota, category, PwD status, and gender pool. Because lower numerical ranks are stronger, ranks well inside historical closing ranks are marked Safe, borderline trends Moderate, and reach options within historical variation Ambitious.",
        },
        {
          question: "Why does JEE Main compare CRL for CSAB Special but Category Rank for JoSAA?",
          answer:
            "In JoSAA counselling, OPEN seats are allocated on CRL rank while EWS, OBC-NCL, SC, ST, and PwD seats compare against respective Category Ranks. In CSAB Special rounds for NIT+ seats, allotments across all categories are evaluated strictly against CRL ranks.",
        },
        {
          question: "Are IIT admissions affected by Home State quotas?",
          answer:
            "No. All IIT programmes participating in JoSAA use All-India (AI) quota exclusively — NIT-style Home State (HS) and Other State (OS) quotas never apply to IIT seats.",
        },
        {
          question: "Does ExamRankPredictor fabricate missing fees, placements, or state medical cutoffs?",
          answer:
            "Never. Wherever official fee structures, NIRF placement figures, or state-level medical quota records are unavailable in the verified database, the platform explicitly marks them as Data unavailable.",
        },
      ]}
    />
  );
}
