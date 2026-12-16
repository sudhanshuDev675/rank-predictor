import type { Metadata } from "next";

import { PredictorWorkbench } from "@/components/PredictorWorkbench";
import {
  GATE_HUB_SLUG,
  getAllStaticBlueprints,
  getExamPath,
  getStaticExamSummaries,
} from "@/lib/examCatalog";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: {
    absolute: SITE_TITLE,
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: `${SITE_URL}/`,
  },
};

export default function HomePage() {
  const staticBlueprints = getAllStaticBlueprints();
  const initialExams = getStaticExamSummaries();

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      alternateName: ["ExamRankPredictor.in", "Exam Rank Predictor"],
      url: `${SITE_URL}/`,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Any",
      description: SITE_DESCRIPTION,
      publisher: { "@id": `${SITE_URL}/#organization` },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
      },
      about: [
        {
          "@type": "Thing",
          name: "GATE Rank Predictor",
          url: `${SITE_URL}/${GATE_HUB_SLUG}`,
        },
        ...staticBlueprints.map((bp) => ({
          "@type": "Thing",
          name: `${bp.short_name} Rank Predictor`,
          url: `${SITE_URL}${getExamPath(bp.exam_id)}`,
        })),
      ],
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PredictorWorkbench initialExams={initialExams} />
    </>
  );
}
