import type { MetadataRoute } from "next";

import { CHAPTER_PRACTICE_SPECS } from "@/lib/chapterCatalog";
import { getAllDedicatedPredictorSlugs } from "@/lib/examCatalog";
import { getAllTestGeneratorSlugs } from "@/lib/testGeneratorSeo";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-19T16:30:00.000Z");

  const predictorEntries: MetadataRoute.Sitemap = getAllDedicatedPredictorSlugs().map((slug) => ({
    url: `${SITE_URL}/${slug}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  const testGeneratorEntries: MetadataRoute.Sitemap = getAllTestGeneratorSlugs().map((slug) => ({
    url: `${SITE_URL}/${slug}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  const chapterEntries: MetadataRoute.Sitemap = CHAPTER_PRACTICE_SPECS.map((ch) => ({
    url: `${SITE_URL}/chapters/${ch.slug}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  return [
    {
      url: `${SITE_URL}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/exams`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/college-predictor`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/jee-main-college-predictor`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/jee-advanced-college-predictor`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/neet-college-predictor`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    ...predictorEntries,
    ...testGeneratorEntries,
    {
      url: `${SITE_URL}/chapters`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    ...chapterEntries,
    {
      url: `${SITE_URL}/daily-practice`,
      lastModified,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/test-studio`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/test-generator/pricing`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/subscription-terms`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${SITE_URL}/about`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/privacy-policy`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/disclaimer`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/contact`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];
}
