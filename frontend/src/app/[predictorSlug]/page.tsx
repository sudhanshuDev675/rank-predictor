import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExamLandingView } from "@/components/ExamLandingView";
import { GateHubLandingView } from "@/components/GateHubLandingView";
import {
  getAllDedicatedPredictorSlugs,
  getAllStaticBlueprints,
  getDedicatedRouteMatch,
} from "@/lib/examCatalog";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllDedicatedPredictorSlugs().map((predictorSlug) => ({
    predictorSlug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ predictorSlug: string }>;
}): Promise<Metadata> {
  const { predictorSlug } = await params;
  const match = getDedicatedRouteMatch(predictorSlug);
  if (!match) {
    return {
      title: "Exam Rank Predictor",
      robots: { index: false, follow: false },
    };
  }

  const { seo } = match;
  const ogImageUrl = `${seo.path}/opengraph-image`;
  const socialTitle = `${seo.title} | ${SITE_NAME}`;

  return {
    title: {
      absolute: seo.title,
    },
    description: seo.description,
    keywords: seo.keywords,
    alternates: {
      canonical: seo.path,
    },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: `${SITE_URL}${seo.path}`,
      siteName: SITE_NAME,
      title: socialTitle,
      description: seo.description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${seo.title} — ${SITE_NAME}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description: seo.description,
      images: [ogImageUrl],
    },
  };
}

export default async function DedicatedPredictorPage({
  params,
}: {
  params: Promise<{ predictorSlug: string }>;
}) {
  const { predictorSlug } = await params;
  const match = getDedicatedRouteMatch(predictorSlug);
  if (!match) {
    notFound();
  }

  const allBlueprints = getAllStaticBlueprints();

  if (match.kind === "gate_hub") {
    return (
      <GateHubLandingView
        branches={match.branches}
        seo={match.seo}
        allBlueprints={allBlueprints}
      />
    );
  }

  return (
    <ExamLandingView
      blueprint={match.blueprint}
      seo={match.seo}
      allBlueprints={allBlueprints}
    />
  );
}
