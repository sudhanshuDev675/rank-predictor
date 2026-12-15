import { notFound, permanentRedirect } from "next/navigation";

import {
  GATE_HUB_SLUG,
  getExamPath,
  getStaticBlueprintBySlug,
} from "@/lib/examCatalog";

export default async function LegacyExamRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const normalized = slug.trim().toLowerCase();

  if (normalized === "gate") {
    permanentRedirect(`/${GATE_HUB_SLUG}`);
  }

  const bp = getStaticBlueprintBySlug(normalized);
  if (!bp) {
    notFound();
  }

  permanentRedirect(getExamPath(bp.exam_id));
}
