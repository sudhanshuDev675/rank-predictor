import type { Metadata } from "next";

import { PredictorWorkbench } from "@/components/PredictorWorkbench";
import {
  GATE_HUB_SLUG,
  blueprintToDetail,
  getAllStaticBlueprints,
  getExamPath,
  getStaticExamSummaries,
} from "@/lib/examCatalog";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { getTestGeneratorPathForExam } from "@/lib/testGeneratorSeo";
import type { StudioExamSummary } from "@/lib/testStudioTypes";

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
  const initialStudioExams: StudioExamSummary[] = staticBlueprints.map((bp) => ({
    code: bp.exam_id,
    name: bp.display_name,
    short_name: bp.short_name,
    conducting_body: bp.conducting_body,
    description: bp.description,
    is_active: bp.is_active,
    official_pattern_ready: false,
    subjects: bp.subjects.map((s) => ({ code: s.id, name: s.label })),
    active_pattern: null,
  }));

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      alternateName: ["ExamRankPredictor.in", "ExamRank AI Studio"],
      url: `${SITE_URL}/`,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "ExamRank AI Studio & Competitive Exam Predictor",
      url: SITE_URL,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Any",
      description: SITE_DESCRIPTION,
      publisher: { "@id": `${SITE_URL}/#organization` },
      offers: [
        {
          "@type": "Offer",
          name: "Free Rank & College Predictors + 5-Question Demo",
          price: "0",
          priceCurrency: "INR",
        },
        {
          "@type": "Offer",
          name: "ExamRank AI Pro (1 Selected Exam, 10 Mock Tests Daily)",
          price: "49",
          priceCurrency: "INR",
        },
      ],
      about: [
        {
          "@type": "Thing",
          name: "ExamRank AI Test Paper Generator",
          url: `${SITE_URL}/ai-test-paper-generator`,
        },
        {
          "@type": "Thing",
          name: "GATE Rank Predictor",
          url: `${SITE_URL}/${GATE_HUB_SLUG}`,
        },
        ...staticBlueprints.map((bp) => ({
          "@type": "Thing",
          name: `${bp.short_name} Rank Predictor & Mock Test Generator`,
          url: `${SITE_URL}${getExamPath(bp.exam_id)}`,
          sameAs: `${SITE_URL}${getTestGeneratorPathForExam(bp.exam_id)}`,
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
      <PredictorWorkbench
        initialExams={initialExams}
        initialStudioExams={initialStudioExams}
        initialDetail={staticBlueprints[0] ? blueprintToDetail(staticBlueprints[0]) : null}
      />
    </>
  );
}
