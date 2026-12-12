const rawProductionUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://examrankpredictor.in");

export const SITE_URL = rawProductionUrl.replace(/\/$/, "");

export const SITE_NAME = "ExamRankPredictor";
export const SITE_TITLE =
  "ExamRankPredictor — JEE Main, JEE Advanced, NEET UG, GATE CS/ECE/EE, CLAT, CAT, UPSC, CUET, UGC NET & SSC CGL";
export const SITE_DESCRIPTION =
  "Predict All-India Rank (P10/P50/P90 quantile intervals), category ranks, and equipercentile shift-normalized scores for JEE Main, JEE Advanced, NEET UG, GATE (CS, ECE, EE), CLAT UG, UPSC Prelims, CUET UG, CAT, UGC NET, and SSC CGL.";
export const SITE_KEYWORDS = [
  "ExamRankPredictor",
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
