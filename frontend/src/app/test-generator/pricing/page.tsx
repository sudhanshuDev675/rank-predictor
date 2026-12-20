import type { Metadata } from "next";

import PricingClientPage from "./PricingClient";
import { buildStaticPageMetadata, DAILY_MOCK_TEST_LIMIT } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: `ExamRank AI Pro Pricing — ₹49/month for Your Exam (${DAILY_MOCK_TEST_LIMIT} Mock Tests Daily)`,
  description:
    `Choose your competitive exam (JEE Main, JEE Advanced, NEET UG, GATE CS/ECE/EE, CAT, CLAT, UPSC Prelims, CUET UG, UGC NET or SSC CGL) and generate up to ${DAILY_MOCK_TEST_LIMIT} AI mock tests per day for ₹49/month.`,
  path: "/test-generator/pricing",
});

export default function TestGeneratorPricingServerPage() {
  return <PricingClientPage />;
}
