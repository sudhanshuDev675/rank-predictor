import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";

import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/manrope/latin-800.css";

import { BrandLogo } from "@/components/BrandLogo";
import { Navbar } from "@/components/Navbar";
import { StudyPaperBackground } from "@/components/StudyPaperBackground";
import { ThemeProvider } from "@/components/ThemeProvider";
import { DEDICATED_EXAM_ROUTES, GATE_HUB_SLUG } from "@/lib/dedicatedRoutes";
import { TEST_GENERATOR_SEO_SPECS } from "@/lib/testGeneratorSeo";
import {
  ADSENSE_CLIENT,
  CONTACT_EMAIL,
  GITHUB_REPO_URL,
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
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen text-[#111827] dark:text-[#F8FAFC]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "EducationalOrganization",
              "@id": `${SITE_URL}/#organization`,
              name: SITE_NAME,
              alternateName: ["examrankpredictor.in", "Exam Rank Predictor"],
              url: SITE_URL,
              logo: `${SITE_URL}/icon`,
              email: CONTACT_EMAIL || "examrankpredictor@gmail.com",
              sameAs: [GITHUB_REPO_URL],
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                email: CONTACT_EMAIL || "examrankpredictor@gmail.com",
                url: `${SITE_URL}/contact`,
                availableLanguage: ["English", "Hindi"],
              },
            }),
          }}
        />
        {ADSENSE_CLIENT ? (
          <Script
            id="google-adsense-script"
            async
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
            crossOrigin="anonymous"
          />
        ) : null}

        <ThemeProvider>
          <StudyPaperBackground />
          <div className="relative z-10 flex min-h-screen flex-col">
            <Navbar />

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
              {children}
            </main>

            <footer className="no-print border-t border-[#E2E8F0] bg-white dark:border-[#314056] dark:bg-[#182233]">
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              <div className="grid gap-6 md:grid-cols-12 md:items-center">
                <div className="space-y-2 md:col-span-7">
                  <BrandLogo compact />
                  <p className="max-w-xl text-xs leading-relaxed text-[#5A677D] dark:text-slate-400">
                    Independent statistical exam rank &amp; percentile prediction platform reporting
                    Best-Case (P10), Expected (P50), and Conservative (P90) estimates. Not affiliated
                    with official exam conducting bodies.
                  </p>
                  {CONTACT_EMAIL ? (
                    <p className="text-xs text-[#5A677D] dark:text-slate-400">
                      Support:{" "}
                      <a
                        href={`mailto:${CONTACT_EMAIL}`}
                        className="font-semibold text-[#3478F6] hover:underline dark:text-[#4F8BFF]"
                      >
                        {CONTACT_EMAIL}
                      </a>
                    </p>
                  ) : null}
                </div>

                <nav
                  aria-label="Footer navigation"
                  className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#5A677D] dark:text-slate-300 md:col-span-5 md:justify-end"
                >
                  <Link href="/" className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]">
                    Home
                  </Link>
                  <Link
                    href="/college-predictor"
                    className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                  >
                    College Predictor
                  </Link>
                  <Link href="/exams" className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]">
                    All Exams
                  </Link>
                  <Link href="/about" className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]">
                    About Us
                  </Link>
                  <Link
                    href="/privacy-policy"
                    className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                  >
                    Privacy Policy
                  </Link>
                  <Link
                    href="/subscription-terms"
                    className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                  >
                    Subscription Terms
                  </Link>
                  <Link
                    href="/disclaimer"
                    className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                  >
                    Disclaimer
                  </Link>
                  <Link
                    href="/contact"
                    className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                  >
                    Contact
                  </Link>
                </nav>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800/80">
                <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
                  Dedicated Exam Rank &amp; College Predictors
                </div>
                <nav
                  aria-label="Dedicated exam predictors"
                  className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-[#5A677D] dark:text-slate-400"
                >
                  <Link
                    href="/jee-main-college-predictor"
                    className="font-semibold text-[#101B33] transition hover:text-[#3478F6] dark:text-slate-200 dark:hover:text-[#4F8BFF]"
                  >
                    JEE Main College Predictor
                  </Link>
                  <Link
                    href="/jee-advanced-college-predictor"
                    className="font-semibold text-[#101B33] transition hover:text-[#3478F6] dark:text-slate-200 dark:hover:text-[#4F8BFF]"
                  >
                    JEE Advanced College Predictor
                  </Link>
                  <Link
                    href="/neet-college-predictor"
                    className="font-semibold text-[#101B33] transition hover:text-[#3478F6] dark:text-slate-200 dark:hover:text-[#4F8BFF]"
                  >
                    NEET UG College Predictor
                  </Link>
                  <Link
                    href={`/${GATE_HUB_SLUG}`}
                    className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                  >
                    GATE Rank Predictor
                  </Link>
                  {DEDICATED_EXAM_ROUTES.map((item) => (
                    <Link
                      key={item.examId}
                      href={`/${item.slug}`}
                      className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                    >
                      {item.keywordPrefix}
                    </Link>
                  ))}
                </nav>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800/80">
                <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
                  AI Mock Test Generators (₹49/month per Exam · 10 Tests Daily)
                </div>
                <nav
                  aria-label="AI Mock Test Generators"
                  className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-[#5A677D] dark:text-slate-400"
                >
                  <Link
                    href="/test-generator/pricing"
                    className="font-semibold text-[#3478F6] transition hover:underline dark:text-[#4F8BFF]"
                  >
                    ExamRank AI Pro Plans (₹49/mo)
                  </Link>
                  <Link
                    href="/daily-practice"
                    className="font-semibold text-[#101B33] transition hover:text-[#3478F6] dark:text-slate-200 dark:hover:text-[#4F8BFF]"
                  >
                    Daily Practice Challenge
                  </Link>
                  <Link
                    href="/chapters"
                    className="font-semibold text-[#101B33] transition hover:text-[#3478F6] dark:text-slate-200 dark:hover:text-[#4F8BFF]"
                  >
                    JEE/NEET/GATE Chapter Guides
                  </Link>
                  {TEST_GENERATOR_SEO_SPECS.map((spec) => (
                    <Link
                      key={spec.slug}
                      href={`/${spec.slug}`}
                      className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                    >
                      {spec.h1.split("(")[0].trim()}
                    </Link>
                  ))}
                </nav>
              </div>
            </div>
          </footer>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
