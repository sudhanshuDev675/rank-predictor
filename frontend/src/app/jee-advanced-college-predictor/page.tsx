import type { Metadata } from "next";

import { CollegePredictorPageShell } from "@/components/CollegePredictorPageShell";

export const metadata: Metadata = {
  title: "JEE Advanced College Predictor 2027 – IIT Admission & JoSAA Cutoffs",
  description:
    "Explore IIT B.Tech and Dual Degree admission possibilities using official JoSAA JEE Advanced historical opening and closing ranks across Category Ranks and Female-only supernumerary seats.",
  alternates: { canonical: "/jee-advanced-college-predictor" },
  openGraph: {
    title: "JEE Advanced College Predictor 2027 – IIT JoSAA Cutoffs",
    description:
      "Compare Safe, Moderate, and Ambitious IIT programmes using multi-year JoSAA All-India (AI) opening and closing ranks.",
    url: "/jee-advanced-college-predictor",
  },
};

export default function JeeAdvancedCollegePredictorPage() {
  return (
    <CollegePredictorPageShell
      defaultExam="jee_adv"
      lockExam={true}
      canonicalPath="/jee-advanced-college-predictor"
      badgeText="JEE Advanced IIT Counselling"
      h1="JEE Advanced College Predictor 2027 — All Participating IITs"
      lead="Evaluate your admission chances across IIT Bombay, IIT Delhi, IIT Madras, IIT Kanpur, IIT Kharagpur, IIT Roorkee, IIT Guwahati, IIT Hyderabad, and newer IITs using verified JoSAA All-India opening and closing ranks."
      highlights={[
        "All Participating IITs & Branches",
        "Strict All-India (AI) Quota — No HS Quota",
        "Regular vs Preparatory Filtered Cleanly",
        "Multi-Year JoSAA Cutoff Trends",
      ]}
      faqs={[
        {
          question: "Are IIT cutoffs compared against CRL Rank or Category Rank?",
          answer:
            "In JoSAA IIT counselling, OPEN category admissions use JEE Advanced CRL Rank, while GEN-EWS, OBC-NCL, SC, ST, and PwD seats use your JEE Advanced Category Rank. Reserved candidates can also view eligible OPEN seats via CRL Rank.",
        },
        {
          question: "Are Preparatory (P-suffix) IIT ranks mixed into regular B.Tech results?",
          answer:
            "No. JoSAA preparatory course cutoffs (marked with a P suffix) are automatically filtered out of standard undergraduate IIT predictions so normal cutoffs remain accurate.",
        },
      ]}
    />
  );
}
