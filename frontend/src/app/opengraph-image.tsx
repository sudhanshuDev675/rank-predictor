import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  const exams = [
    { name: "JEE Main", accent: "#2563eb" },
    { name: "NEET UG", accent: "#059669" },
    { name: "UPSC Prelims", accent: "#b45309" },
    { name: "CUET UG", accent: "#0284c7" },
    { name: "CAT", accent: "#7c3aed" },
    { name: "SSC CGL", accent: "#dc2626" },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0f172a",
          color: "#f8fafc",
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              backgroundColor: "#1e293b",
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              gap: "6px",
              padding: "10px",
              border: "1px solid #334155",
            }}
          >
            <div style={{ width: "8px", height: "16px", backgroundColor: "#60a5fa", borderRadius: "3px" }} />
            <div style={{ width: "8px", height: "24px", backgroundColor: "#34d399", borderRadius: "3px" }} />
            <div style={{ width: "8px", height: "32px", backgroundColor: "#a78bfa", borderRadius: "3px" }} />
          </div>
          <div style={{ fontSize: "28px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            Rank Predictor
          </div>
          <div
            style={{
              fontSize: "18px",
              color: "#cbd5e1",
              backgroundColor: "#1e293b",
              padding: "6px 14px",
              borderRadius: "999px",
              border: "1px solid #334155",
            }}
          >
            Quantile LightGBM • Shift Normalization
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "54px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
            }}
          >
            Dynamic Exam Rank &amp; Percentile Engine
          </div>
          <div style={{ fontSize: "24px", color: "#94a3b8", lineHeight: 1.4 }}>
            Estimate P10 / P50 / P90 All-India &amp; Category Ranks with equipercentile shift
            normalization.
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
          {exams.map((exam) => (
            <div
              key={exam.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                backgroundColor: "#1e293b",
                border: "1px solid #334155",
                borderRadius: "12px",
                padding: "10px 18px",
                fontSize: "20px",
                fontWeight: 600,
              }}
            >
              <div
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "999px",
                  backgroundColor: exam.accent,
                }}
              />
              {exam.name}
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
