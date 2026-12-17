import type { Metadata } from "next";

import PricingClientPage from "./PricingClient";
import { buildStaticPageMetadata } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "ExamRank AI Pro Pricing — ₹49/month for Your Exam (10 Mock Tests Daily)",
  description:
    "Choose your competitive exam (JEE Main, JEE Advanced, NEET UG, GATE CS/ECE/EE, CAT, CLAT, UPSC Prelims, CUET UG, UGC NET or SSC CGL) and generate up to 10 AI mock tests per day for ₹49/month.",
  path: "/test-generator/pricing",
});

export default function TestGeneratorPricingServerPage() {
  return <PricingClientPage />;
}
