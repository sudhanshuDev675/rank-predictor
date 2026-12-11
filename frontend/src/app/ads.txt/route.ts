import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  const rawClient =
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT || process.env.ADSENSE_PUBLISHER_ID || "";
  const cleaned = rawClient.trim().replace(/^ca-/, "");

  const body = cleaned
    ? `google.com, ${cleaned}, DIRECT, f08c47fec0942fa0\n`
    : "# Set NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXXXXXX (or ADSENSE_PUBLISHER_ID=pub-XXXXXXXXXXXXXXXX) in Vercel Environment Variables to serve your verified ads.txt line.\n";

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
