import { ImageResponse } from "next/og";

import { formatCandidatesCompact } from "@/lib/blueprintUtils";
import { getAllDedicatedPredictorSlugs, getDedicatedRouteMatch } from "@/lib/examCatalog";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export function generateStaticParams() {
  return getAllDedicatedPredictorSlugs().map((predictorSlug) => ({
    predictorSlug,
  }));
}

export default async function DedicatedPredictorOpenGraphImage({
  params,
}: {
  params: Promise<{ predictorSlug: string }>;
}) {
  const { predictorSlug } = await params;
  const match = getDedicatedRouteMatch(predictorSlug);

  let heading = "ExamRankPredictor";
  let subheading = "Predict P10 / P50 / P90 All-India & Category Ranks";
  let metrics = [
    { label: "Exams Supported", value: "12+ National Tests" },
    { label: "Quantile Output", value: "P10 / P50 / P90" },
    { label: "Normalization", value: "Equipercentile" },
    { label: "Access", value: "Free · Zero Signup" },
  ];

  if (match?.kind === "exam") {
    const { blueprint: bp, seo } = match;
    heading = seo.heading;
    subheading = `${bp.display_name} · Conducted by ${bp.conducting_body}`;
    metrics = [
      { label: "Max Marks", value: `${bp.scoring.total_max_marks}` },
      {
        label: "Marking Scheme",
        value: `+${bp.scoring.correct_marks} / ${bp.scoring.incorrect_marks}`,
      },
      {
        label: `${bp.academic_year} Est. Pool`,
        value: `~${formatCandidatesCompact(bp.total_candidates)}`,
      },
      { label: "Quantile Output", value: "P10 / P50 / P90" },
    ];
  } else if (match?.kind === "gate_hub") {
    const year = match.branches[0]?.academic_year ?? 2026;
    const totalPool = match.branches.reduce((acc, item) => acc + item.total_candidates, 0);
    heading = `GATE Rank Predictor ${year} — CS, ECE & EE`;
    subheading = "Graduate Aptitude Test in Engineering · Multi-Branch Rank & Cutoff Estimator";
    metrics = [
      { label: "Supported Papers", value: "CS · ECE · EE" },
      { label: "Max Marks", value: "100 Marks" },
      { label: "Combined Pool", value: `~${formatCandidatesCompact(totalPool)}` },
      { label: "Quantile Output", value: "P10 / P50 / P90" },
    ];
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#101b33",
          color: "#ffffff",
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "54px",
                height: "54px",
                borderRadius: "14px",
                backgroundColor: "#18284a",
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
                gap: "6px",
                padding: "11px",
                border: "1px solid #2a3e6b",
              }}
            >
              <div
                style={{
                  width: "8px",
                  height: "16px",
                  backgroundColor: "#60a5fa",
                  borderRadius: "3px",
                }}
              />
              <div
                style={{
                  width: "8px",
                  height: "24px",
                  backgroundColor: "#3478f6",
                  borderRadius: "3px",
                }}
              />
              <div
                style={{
                  width: "8px",
                  height: "32px",
                  backgroundColor: "#16a36a",
                  borderRadius: "3px",
                }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: "28px", fontWeight: 800, letterSpacing: "-0.02em" }}>
                ExamRankPredictor
              </div>
              <div style={{ fontSize: "15px", color: "#94a3b8" }}>examrankpredictor.in</div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              fontSize: "17px",
              color: "#86efac",
              backgroundColor: "rgba(22, 163, 106, 0.16)",
              padding: "8px 18px",
              borderRadius: "999px",
              border: "1px solid rgba(22, 163, 106, 0.45)",
              fontWeight: 700,
            }}
          >
            Free · No Signup Required
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div
            style={{
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
            }}
          >
            {heading}
          </div>
          <div style={{ fontSize: "24px", color: "#cbd5e1", lineHeight: 1.38 }}>
            {subheading}
          </div>
        </div>

        <div style={{ display: "flex", gap: "16px" }}>
          {metrics.map((item) => (
            <div
              key={item.label}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                gap: "6px",
                backgroundColor: "#18284a",
                border: "1px solid #2a3e6b",
                borderRadius: "14px",
                padding: "16px 20px",
              }}
            >
              <div style={{ fontSize: "14px", color: "#94a3b8", fontWeight: 600 }}>
                {item.label}
              </div>
              <div style={{ fontSize: "22px", color: "#ffffff", fontWeight: 800 }}>
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
