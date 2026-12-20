import type { Metadata } from "next";

const rawProductionUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://examrankpredictor.in");

export const SITE_URL = rawProductionUrl.replace(/\/$/, "");

export const DAILY_MOCK_TEST_LIMIT = 5;

export const SITE_NAME = "ExamRankPredictor";
export const SITE_TITLE = "ExamRankPredictor 2027 — AI Mock Tests, Rank & College Predictors";
export const SITE_DESCRIPTION =
  `Prepare for JEE, NEET, GATE and other competitive exams with personalized AI mock tests. Generate up to ${DAILY_MOCK_TEST_LIMIT} tests daily for your chosen exam at ₹49/month. Explore free rank and college predictors.`;
export const SITE_KEYWORDS = [
  "ExamRankPredictor",
  "ExamRank AI Studio",
  "AI mock test generator",
  "exam test paper generator",
  "exam rank predictor",
  "JEE Main rank predictor",
  "JEE Advanced rank predictor",
  "NEET UG rank predictor",
  "GATE CS rank predictor",
  "GATE ECE rank predictor",
  "GATE EE rank predictor",
  "CLAT UG rank predictor",
  "UPSC Prelims rank predictor",
  "CUET UG percentile predictor",
  "CAT percentile predictor",
  "UGC NET percentile predictor",
  "SSC CGL rank predictor",
  "shift normalization calculator",
  "marks vs percentile vs rank",
  "quantile LightGBM rank estimator",
];

export const ADSENSE_CLIENT = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "").trim();
export const ADSENSE_SLOT_HOME = (process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME || "").trim();
export const CONTACT_EMAIL = (
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || "examrankpredictor@gmail.com"
).trim();
export const GITHUB_REPO_URL = "https://github.com/sudhanshuDev675/rank-predictor";

/**
 * Builds consistent canonical, Open Graph, and Twitter metadata for static pages.
 */
export function buildStaticPageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const fullTitle = `${title} | ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: `${SITE_URL}${path}`,
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${title} — ${SITE_NAME}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: ["/opengraph-image"],
    },
  };
}
