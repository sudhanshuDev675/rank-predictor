export interface DedicatedExamRouteSpec {
  examId: string;
  legacySlug: string;
  slug: string;
  navLabel: string;
  keywordPrefix: string;
  mode: "rank" | "percentile";
}

export const GATE_HUB_SLUG = "gate-rank-predictor";
export const GATE_BRANCH_EXAM_IDS = ["gate_cs", "gate_ece", "gate_ee"] as const;

export const DEDICATED_EXAM_ROUTES: readonly DedicatedExamRouteSpec[] = [
  {
    examId: "jee_main",
    legacySlug: "jee-main",
    slug: "jee-main-rank-predictor",
    navLabel: "JEE Main",
    keywordPrefix: "JEE Main Rank Predictor",
    mode: "rank",
  },
  {
    examId: "jee_adv",
    legacySlug: "jee-adv",
    slug: "jee-advanced-rank-predictor",
    navLabel: "JEE Advanced",
    keywordPrefix: "JEE Advanced Rank Predictor",
    mode: "rank",
  },
  {
    examId: "neet_ug",
    legacySlug: "neet-ug",
    slug: "neet-rank-predictor",
    navLabel: "NEET UG",
    keywordPrefix: "NEET Rank Predictor",
    mode: "rank",
  },
  {
    examId: "gate_cs",
    legacySlug: "gate-cs",
    slug: "gate-cs-rank-predictor",
    navLabel: "GATE CS",
    keywordPrefix: "GATE CS Rank Predictor",
    mode: "rank",
  },
  {
    examId: "gate_ece",
    legacySlug: "gate-ece",
    slug: "gate-ece-rank-predictor",
    navLabel: "GATE ECE",
    keywordPrefix: "GATE ECE Rank Predictor",
    mode: "rank",
  },
  {
    examId: "gate_ee",
    legacySlug: "gate-ee",
    slug: "gate-ee-rank-predictor",
    navLabel: "GATE EE",
    keywordPrefix: "GATE EE Rank Predictor",
    mode: "rank",
  },
  {
    examId: "cat",
    legacySlug: "cat",
    slug: "cat-percentile-predictor",
    navLabel: "CAT",
    keywordPrefix: "CAT Percentile Predictor",
    mode: "percentile",
  },
  {
    examId: "clat_ug",
    legacySlug: "clat-ug",
    slug: "clat-rank-predictor",
    navLabel: "CLAT UG",
    keywordPrefix: "CLAT Rank Predictor",
    mode: "rank",
  },
  {
    examId: "cuet_ug",
    legacySlug: "cuet-ug",
    slug: "cuet-percentile-predictor",
    navLabel: "CUET UG",
    keywordPrefix: "CUET Percentile Predictor",
    mode: "percentile",
  },
  {
    examId: "upsc_prelims",
    legacySlug: "upsc-prelims",
    slug: "upsc-prelims-rank-predictor",
    navLabel: "UPSC Prelims",
    keywordPrefix: "UPSC Prelims Rank Predictor",
    mode: "rank",
  },
  {
    examId: "ugc_net",
    legacySlug: "ugc-net",
    slug: "ugc-net-percentile-predictor",
    navLabel: "UGC NET",
    keywordPrefix: "UGC NET Percentile Predictor",
    mode: "percentile",
  },
  {
    examId: "ssc_cgl",
    legacySlug: "ssc-cgl",
    slug: "ssc-cgl-rank-predictor",
    navLabel: "SSC CGL",
    keywordPrefix: "SSC CGL Rank Predictor",
    mode: "rank",
  },
] as const;

export function getLegacyExamRedirects(): Array<{ source: string; destination: string }> {
  return [
    ...DEDICATED_EXAM_ROUTES.map((item) => ({
      source: `/exams/${item.legacySlug}`,
      destination: `/${item.slug}`,
    })),
    {
      source: "/exams/gate",
      destination: `/${GATE_HUB_SLUG}`,
    },
  ];
}
