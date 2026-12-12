import type { Metadata } from "next";

import { AdSlot } from "@/components/AdSlot";
import { ExamGuideAndFaq } from "@/components/ExamGuideAndFaq";
import { PredictorWorkbench } from "@/components/PredictorWorkbench";
import { ADSENSE_SLOT_HOME, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any",
  description: SITE_DESCRIPTION,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "INR",
  },
  about: [
    { "@type": "Thing", name: "JEE Main Rank Predictor" },
    { "@type": "Thing", name: "JEE Advanced Rank Predictor" },
    { "@type": "Thing", name: "NEET UG Rank Predictor" },
    { "@type": "Thing", name: "GATE CS Rank Predictor" },
    { "@type": "Thing", name: "CLAT UG Rank Predictor" },
    { "@type": "Thing", name: "UPSC CSE Prelims Rank Predictor" },
    { "@type": "Thing", name: "CUET UG Percentile Predictor" },
    { "@type": "Thing", name: "CAT Percentile Predictor" },
    { "@type": "Thing", name: "UGC NET Percentile Predictor" },
    { "@type": "Thing", name: "SSC CGL Tier-I Rank Predictor" },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PredictorWorkbench />
      <AdSlot slot={ADSENSE_SLOT_HOME} format="horizontal" />
      <ExamGuideAndFaq />
    </>
  );
}
