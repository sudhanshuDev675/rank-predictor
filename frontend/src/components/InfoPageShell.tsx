import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

interface InfoPageShellProps {
  badge: string;
  title: string;
  subtitle: string;
  lastUpdated?: string;
  children: ReactNode;
}

const RELATED_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/disclaimer", label: "Disclaimer" },
  { href: "/contact", label: "Contact" },
];

export function InfoPageShell({
  badge,
  title,
  subtitle,
  lastUpdated,
  children,
}: InfoPageShellProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#101B33] shadow-2xs transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#111C33] dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to ExamRankPredictor
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          {RELATED_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[#5A677D] transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#111C33] dark:text-slate-300"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <article className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[#3478F6]"
        />

        <header className="border-b border-slate-100 pb-6 pt-1 dark:border-slate-800">
          <span className="inline-flex items-center rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
            {badge}
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
            {subtitle}
          </p>
          {lastUpdated ? (
            <p className="mt-2 text-xs font-medium text-[#5A677D] dark:text-slate-400">
              Last updated: {lastUpdated}
            </p>
          ) : null}
        </header>

        <div className="mt-6 space-y-6 text-sm leading-relaxed text-[#202B3C] dark:text-slate-300">
          {children}
        </div>
      </article>
    </div>
  );
}
