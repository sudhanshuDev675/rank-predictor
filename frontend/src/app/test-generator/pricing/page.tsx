import type { Metadata } from "next";

import PricingClientPage from "./PricingClient";
import { buildStaticPageMetadata } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "ExamRank AI Pro Pricing — ₹49/month for All 12+ Exams",
  description:
    "Single student subscription priced at ₹49/month covering JEE, NEET, GATE CS/ECE/EE, CAT, CLAT, UPSC, CUET, UGC NET & SSC CGL AI mock tests and A4 PDFs.",
  path: "/test-generator/pricing",
});

export default function TestGeneratorPricingServerPage() {
  return <PricingClientPage />;
}
