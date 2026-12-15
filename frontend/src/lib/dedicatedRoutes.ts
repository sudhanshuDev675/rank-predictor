export interface DedicatedExamRouteSpec {
  examId: string;
  legacySlug: string;
  slug: string;
  navLabel: string;
  keywordPrefix: string;
  mode: "rank" | "percentile";
  descriptionTemplate: string;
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
    descriptionTemplate:
      "Predict your JEE Main {year} rank and percentile based on expected marks or response sheets. Free calculator with calibrated benchmarks.",
  },
  {
    examId: "jee_adv",
    legacySlug: "jee-adv",
    slug: "jee-advanced-rank-predictor",
    navLabel: "JEE Advanced",
    keywordPrefix: "JEE Advanced Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your JEE Advanced {year} All-India and category ranks out of 360 marks. Free calculator with Paper 1 & 2 weights and cutoff benchmarks.",
  },
  {
    examId: "neet_ug",
    legacySlug: "neet-ug",
    slug: "neet-rank-predictor",
    navLabel: "NEET UG",
    keywordPrefix: "NEET Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your NEET UG {year} All-India Rank, percentile, and category rank out of 720 marks. Free medical rank calculator with cutoff benchmarks.",
  },
  {
    examId: "gate_cs",
    legacySlug: "gate-cs",
    slug: "gate-cs-rank-predictor",
    navLabel: "GATE CS",
    keywordPrefix: "GATE CS Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your GATE CS {year} All-India Rank and percentile out of 100 marks or response sheets. Free Computer Science calculator with cutoffs.",
  },
  {
    examId: "gate_ece",
    legacySlug: "gate-ece",
    slug: "gate-ece-rank-predictor",
    navLabel: "GATE ECE",
    keywordPrefix: "GATE ECE Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your GATE ECE {year} All-India Rank and percentile out of 100 marks or response sheets. Free Electronics & Comm calculator with cutoffs.",
  },
  {
    examId: "gate_ee",
    legacySlug: "gate-ee",
    slug: "gate-ee-rank-predictor",
    navLabel: "GATE EE",
    keywordPrefix: "GATE EE Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your GATE EE {year} All-India Rank and percentile out of 100 marks or response sheets. Free Electrical Engg calculator with cutoffs.",
  },
  {
    examId: "cat",
    legacySlug: "cat",
    slug: "cat-percentile-predictor",
    navLabel: "CAT",
    keywordPrefix: "CAT Percentile Predictor",
    mode: "percentile",
    descriptionTemplate:
      "Predict your CAT {year} percentile and rank from VARC, DILR & QA marks or response sheets. Free calculator with slot normalization & cutoffs.",
  },
  {
    examId: "clat_ug",
    legacySlug: "clat-ug",
    slug: "clat-rank-predictor",
    navLabel: "CLAT UG",
    keywordPrefix: "CLAT Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your CLAT UG {year} All-India Rank and percentile out of 120 marks across all 5 law sections. Free calculator with category cutoffs.",
  },
  {
    examId: "cuet_ug",
    legacySlug: "cuet-ug",
    slug: "cuet-percentile-predictor",
    navLabel: "CUET UG",
    keywordPrefix: "CUET Percentile Predictor",
    mode: "percentile",
    descriptionTemplate:
      "Predict your CUET UG {year} percentile and rank from Domain, Language & General Test marks. Free calculator with shift normalization & cutoffs.",
  },
  {
    examId: "upsc_prelims",
    legacySlug: "upsc-prelims",
    slug: "upsc-prelims-rank-predictor",
    navLabel: "UPSC Prelims",
    keywordPrefix: "UPSC Prelims Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your UPSC CSE Prelims {year} score percentile and rank tier out of 200 GS Paper 1 marks. Free calculator with category cutoff estimates.",
  },
  {
    examId: "ugc_net",
    legacySlug: "ugc-net",
    slug: "ugc-net-percentile-predictor",
    navLabel: "UGC NET",
    keywordPrefix: "UGC NET Percentile Predictor",
    mode: "percentile",
    descriptionTemplate:
      "Predict your UGC NET {year} percentile and rank from Paper 1 & Paper 2 marks out of 300. Free calculator with JRF & qualifying cutoff benchmarks.",
  },
  {
    examId: "ssc_cgl",
    legacySlug: "ssc-cgl",
    slug: "ssc-cgl-rank-predictor",
    navLabel: "SSC CGL",
    keywordPrefix: "SSC CGL Rank Predictor",
    mode: "rank",
    descriptionTemplate:
      "Predict your SSC CGL {year} Tier-II rank and percentile out of 390 marks across all sections. Free shift-normalized calculator with cutoffs.",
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
