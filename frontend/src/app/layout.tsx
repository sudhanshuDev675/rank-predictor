import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";

import { Navbar } from "@/components/Navbar";
import {
  ADSENSE_CLIENT,
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/site";
import "./globals.css";

const googleVerificationTokens = (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "")
  .split(",")
  .map((token) => token.trim())
  .filter(Boolean);

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  verification:
    googleVerificationTokens.length > 0
      ? {
          google:
            googleVerificationTokens.length === 1
              ? googleVerificationTokens[0]
              : googleVerificationTokens,
        }
      : undefined,
  other: ADSENSE_CLIENT ? { "google-adsense-account": ADSENSE_CLIENT } : undefined,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col text-slate-900">
        {ADSENSE_CLIENT ? (
          <Script
            id="google-adsense-script"
            async
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
            crossOrigin="anonymous"
          />
        ) : null}
        <Navbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
        <footer className="border-t border-indigo-100/80 bg-white/75 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <div className="space-y-1">
              <div className="font-semibold text-slate-700">
                {SITE_NAME} · Statistical Exam Rank &amp; Percentile Estimator
              </div>
              <p>
                Estimates cover Optimistic (P10), Expected (P50), and Safe (P90) bounds and are not
                affiliated with official exam bodies.
              </p>
            </div>
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 font-semibold text-slate-600"
            >
              <Link href="/" className="transition hover:text-indigo-700">
                Predictor
              </Link>
              <Link href="/about" className="transition hover:text-indigo-700">
                About
              </Link>
              <Link href="/privacy-policy" className="transition hover:text-indigo-700">
                Privacy Policy
              </Link>
              <Link href="/disclaimer" className="transition hover:text-indigo-700">
                Disclaimer
              </Link>
              <Link href="/contact" className="transition hover:text-indigo-700">
                Contact
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
