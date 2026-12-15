import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          gap: "14px",
          padding: "38px",
          borderRadius: "40px",
          backgroundColor: "#101b33",
        }}
      >
        <div
          style={{
            width: "24px",
            height: "46px",
            borderRadius: "8px",
            backgroundColor: "#60a5fa",
          }}
        />
        <div
          style={{
            width: "24px",
            height: "72px",
            borderRadius: "8px",
            backgroundColor: "#3478f6",
          }}
        />
        <div
          style={{
            width: "24px",
            height: "100px",
            borderRadius: "8px",
            backgroundColor: "#16a36a",
          }}
        />
      </div>
    ),
    {
      ...size,
    }
  );
}
