import type { Metadata } from "next";

import { CollegePredictorPageShell } from "@/components/CollegePredictorPageShell";

export const metadata: Metadata = {
  title: "NEET UG College Predictor 2027 – AIIMS, JIPMER, MBBS & BDS Cutoffs",
  description:
    "Check NEET UG MBBS and BDS admission chances across AIIMS, JIPMER, Government Medical Colleges, Central Universities, ESIC, and Deemed Universities using verified MCC official allotment cutoffs.",
  alternates: { canonical: "/neet-college-predictor" },
  openGraph: {
    title: "NEET UG College Predictor 2027 – MCC AIQ, AIIMS & MBBS Cutoffs",
    description:
      "Predict MBBS and BDS colleges by NEET All-India Rank across AIQ 15%, 100% AIIMS/BHU/JIPMER Open Seat, Central University, Deemed, and Dental quotas.",
    url: "/neet-college-predictor",
  },
};

export default function NeetCollegePredictorPage() {
  return (
    <CollegePredictorPageShell
      defaultExam="neet_ug"
      lockExam={true}
      canonicalPath="/neet-college-predictor"
      badgeText="NEET UG Medical & Dental"
      h1="NEET UG College Predictor 2027 — MBBS, AIIMS, JIPMER & BDS"
      lead="Analyze historical MCC NEET UG allotment cutoffs for AIIMS, JIPMER, BHU, AMU, Delhi University, Government Medical Colleges (15% AIQ), Deemed Universities, and Government Dental Colleges using your NEET All-India Rank."
      highlights={[
        "AIIMS & JIPMER 100% Open Seat Rules",
        "15% AIQ vs Institutional / Central Quotas",
        "MBBS & BDS Course Filters",
        "NEET Qualifying Cutoff vs Allotment Distinction",
      ]}
      faqs={[
        {
          question: "Why doesn't every NEET college follow an 85% State / 15% AIQ split?",
          answer:
            "Central institutions follow distinct seat allocation rules: AIIMS, BHU, and AMU (Open) allocate seats via 100% MCC Open/Institutional quotas, JIPMER allocates Internal Puducherry UT quota separately alongside Open seats, DU/IP medical seats carry 85% Delhi domicile quota, and Deemed Universities conduct 100% counselling through MCC.",
        },
        {
          question: "Is the NEET qualifying percentile the same as a college admission cutoff?",
          answer:
            "No. Clearing the NTA NEET qualifying percentile (e.g., 50th percentile for General) only establishes eligibility for counselling — actual MBBS/BDS admissions depend on closing All-India Ranks in MCC and State counselling rounds.",
        },
      ]}
    />
  );
}
