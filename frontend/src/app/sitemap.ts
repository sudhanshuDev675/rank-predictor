import type { MetadataRoute } from "next";

import { examIdToSlug, getAllStaticBlueprints } from "@/lib/examCatalog";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-13T00:00:00.000Z");

  const examEntries: MetadataRoute.Sitemap = getAllStaticBlueprints().map((bp) => ({
    url: `${SITE_URL}/exams/${examIdToSlug(bp.exam_id)}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.9,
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
    ...examEntries,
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
