import type { Metadata } from "next";

import { CollegePredictorPageShell } from "@/components/CollegePredictorPageShell";

export const metadata: Metadata = {
  title: "JEE Main College Predictor 2027 – NIT, IIIT & GFTI (JoSAA + CSAB)",
  description:
    "Predict NIT, IIIT, and GFTI admission chances by JEE Main CRL or Category Rank using official JoSAA & CSAB historical opening and closing ranks with Home State & Female-only quotas.",
  alternates: { canonical: "/jee-main-college-predictor" },
  openGraph: {
    title: "JEE Main College Predictor 2027 – NIT, IIIT & GFTI",
    description:
      "Check Safe, Moderate, and Ambitious NITs, IIITs, and GFTIs across Home State, Other State, Category Rank, and CSAB Special CRL rounds.",
    url: "/jee-main-college-predictor",
  },
};

export default function JeeMainCollegePredictorPage() {
  return (
    <CollegePredictorPageShell
      defaultExam="jee_main"
      lockExam={true}
      canonicalPath="/jee-main-college-predictor"
      badgeText="JEE Main JoSAA & CSAB"
      h1="JEE Main College Predictor 2027 — NITs, IIITs & GFTIs"
      lead="Match your JEE Main CRL Rank and Category Rank against verified JoSAA and CSAB Special historical cutoffs across Home State (HS), Other State (OS), and All-India quotas, including CSE, AI, ECE, Mechanical, and Civil branches."
      highlights={[
        "JoSAA + CSAB Special Rounds",
        "Home State (HS) & Other State (OS) Rules",
        "Category Rank vs CRL Auto-Handling",
        "Verified NIRF Rankings & Fees",
      ]}
      faqs={[
        {
          question: "Which rank should I enter for JEE Main OBC-NCL, EWS, SC, or ST seats?",
          answer:
            "Enter both your CRL Rank and Category Rank when predicting NIT, IIIT, and GFTI admissions. Our engine automatically matches JoSAA OPEN seats using your CRL Rank, JoSAA reserved seats using your Category Rank, and CSAB Special rounds using your CRL Rank.",
        },
        {
          question: "How does Home State (HS) vs Other State (OS) quota work at NITs?",
          answer:
            "50% of seats in NITs are reserved under Home State (HS) quota for students whose Class 12 qualifying examination was completed in that state, while the remaining 50% fall under Other State (OS) quota. IIITs and many GFTIs operate strictly on All-India (AI) quota.",
        },
      ]}
    />
  );
}
