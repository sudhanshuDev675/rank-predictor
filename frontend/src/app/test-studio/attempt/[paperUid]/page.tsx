import type { Metadata } from "next";

import { OnlineMockRunner } from "@/components/test-studio/OnlineMockRunner";

export const metadata: Metadata = {
  title: "Online Mock Test Interface",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function OnlineAttemptPage({
  params,
}: {
  params: Promise<{ paperUid: string }>;
}) {
  const { paperUid } = await params;
  return <OnlineMockRunner paperUid={paperUid} />;
}
