import { ImageResponse } from "next/og";

export const size = {
  width: 96,
  height: 96,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          gap: "8px",
          padding: "20px",
          borderRadius: "48px",
          backgroundColor: "#101b33",
        }}
      >
        <div
          style={{
            width: "13px",
            height: "24px",
            borderRadius: "4px",
            backgroundColor: "#60a5fa",
          }}
        />
        <div
          style={{
            width: "13px",
            height: "38px",
            borderRadius: "4px",
            backgroundColor: "#3478f6",
          }}
        />
        <div
          style={{
            width: "13px",
            height: "52px",
            borderRadius: "4px",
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
