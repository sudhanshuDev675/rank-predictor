import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  const exams = [
    { name: "JEE Main", accent: "#3478f6" },
    { name: "NEET UG", accent: "#16a36a" },
    { name: "UPSC Prelims", accent: "#d97706" },
    { name: "GATE CS / ECE / EE", accent: "#6366f1" },
    { name: "CAT", accent: "#8b5cf6" },
    { name: "CUET UG", accent: "#0284c7" },
    { name: "CLAT UG", accent: "#db2777" },
    { name: "SSC CGL", accent: "#ef4444" },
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
              <div style={{ width: "8px", height: "16px", backgroundColor: "#60a5fa", borderRadius: "3px" }} />
              <div style={{ width: "8px", height: "24px", backgroundColor: "#3478f6", borderRadius: "3px" }} />
              <div style={{ width: "8px", height: "32px", backgroundColor: "#16a36a", borderRadius: "3px" }} />
            </div>
            <div style={{ fontSize: "30px", fontWeight: 800, letterSpacing: "-0.02em" }}>
              ExamRankPredictor
            </div>
          </div>
          <div
            style={{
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

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
            }}
          >
            Your Exam Score. Your Future. Your Rank.
          </div>
          <div style={{ fontSize: "24px", color: "#cbd5e1", lineHeight: 1.4 }}>
            Predict P10 / P50 / P90 All-India &amp; Category Ranks with equipercentile shift normalization.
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
                backgroundColor: "#18284a",
                border: "1px solid #2a3e6b",
                borderRadius: "12px",
                padding: "10px 18px",
                fontSize: "19px",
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
