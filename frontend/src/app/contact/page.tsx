import type { Metadata } from "next";

import { ContactCard } from "@/components/ContactCard";
import { InfoPageShell } from "@/components/InfoPageShell";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `Contact ${SITE_NAME} for blueprint feedback, cutoff updates, bug reports, or advertising inquiries.`,
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <InfoPageShell
      badge="Get In Touch"
      title={`Contact ${SITE_NAME}`}
      subtitle="Questions, score-table updates, new exam requests, or advertising & sponsorship inquiries."
      lastUpdated="December 11, 2026"
    >
      <ContactCard />
    </InfoPageShell>
  );
}
