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
  { href: "/about", label: "About" },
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
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-white hover:text-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Rank Predictor
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          {RELATED_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full bg-white/80 px-3 py-1 text-slate-600 ring-1 ring-slate-200/80 transition hover:bg-indigo-50 hover:text-indigo-700"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <article className="relative overflow-hidden rounded-3xl border border-indigo-100/90 bg-white/95 p-6 shadow-sm sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500"
        />

        <header className="border-b border-slate-100 pb-6 pt-1">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
            {badge}
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{subtitle}</p>
          {lastUpdated ? (
            <p className="mt-2 text-xs font-medium text-slate-400">
              Last updated: {lastUpdated}
            </p>
          ) : null}
        </header>

        <div className="mt-6 space-y-6 text-sm leading-relaxed text-slate-700">{children}</div>
      </article>
    </div>
  );
}
