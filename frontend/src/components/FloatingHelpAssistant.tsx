"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ChevronRight,
  HelpCircle,
  Mail,
  MessageCircleQuestion,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

import { CONTACT_EMAIL } from "@/lib/site";
import type { ExamBlueprintConfig } from "@/lib/types";

interface FloatingHelpAssistantProps {
  activeBlueprint: ExamBlueprintConfig | null;
  stickyCtaVisible?: boolean;
}

const HELP_TOPICS = [
  {
    q: "How does shift normalization change my marks?",
    a: "Equipercentile normalization maps your percentile position inside a tough or easy shift onto the baseline score scale—raising effective scores on tough shifts and calibrating easy shifts fairly.",
  },
  {
    q: "How are Best-Case (P10) and Conservative (P90) ranks calculated?",
    a: "Three calibrated statistical models predict the 10th, 50th, and 90th percentile outcomes around your rank, creating an 80% statistical confidence range.",
  },
  {
    q: "How do I auto-calculate from my response sheet?",
    a: "Inside Step 2, switch to 'Import Response Sheet / URL', paste your Digialm/NTA HTML link or upload a saved .html/.csv/.json file. Negative marking and section accuracy calculate automatically.",
  },
  {
    q: "Do I need to register or share a phone number?",
    a: "Never. ExamRankPredictor requires zero login, zero OTPs, and zero lead-generation forms.",
  },
];

export function FloatingHelpAssistant({
  activeBlueprint,
  stickyCtaVisible = false,
}: FloatingHelpAssistantProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);

  const filteredTopics = HELP_TOPICS.filter((item) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
  });

  return (
    <div
      className={`no-print fixed right-4 z-50 flex flex-col items-end gap-3 transition-[bottom] duration-200 sm:right-5 ${
        stickyCtaVisible ? "bottom-20 md:bottom-5" : "bottom-5"
      }`}
    >
      {open ? (
        <div
          role="dialog"
          aria-label="ExamRankPredictor Help and FAQ Assistant"
          className="animate-fade-slide-up w-[calc(100vw-2.5rem)] max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111C33]"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between bg-[#101B33] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <MessageCircleQuestion className="h-4 w-4 text-[#3478F6]" />
              <div>
                <div className="text-xs font-bold">Predictor Help &amp; FAQ</div>
                <div className="text-[10px] text-slate-300">
                  {activeBlueprint
                    ? `Active: ${activeBlueprint.short_name} (+${activeBlueprint.scoring.correct_marks} / ${activeBlueprint.scoring.incorrect_marks})`
                    : "Instant guidance & marking rules"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help assistant"
              className="rounded-lg p-1 text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 p-4">
            {/* Quick Contextual Spec */}
            {activeBlueprint ? (
              <div className="rounded-xl border border-blue-100 bg-[#F5F7FB] p-3 text-[11px] dark:border-slate-700 dark:bg-[#16233F]">
                <div className="font-bold text-[#101B33] dark:text-white">
                  {activeBlueprint.display_name}
                </div>
                <div className="mt-1 text-[#5A677D] dark:text-slate-300">
                  Max Marks: <strong>{activeBlueprint.scoring.total_max_marks}</strong> · Shifts:{" "}
                  <strong>{activeBlueprint.shifts.length}</strong> · Categories:{" "}
                  <strong>{activeBlueprint.categories.length}</strong>
                </div>
              </div>
            ) : null}

            {/* Search Help */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A677D]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search rank, percentile, response sheet..."
                className="w-full rounded-xl border border-slate-200 bg-[#F5F7FB] py-2 pl-8 pr-3 text-xs text-[#101B33] placeholder:text-slate-400 focus:border-[#3478F6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
              />
            </div>

            {/* FAQ List */}
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {filteredTopics.map((topic, idx) => {
                const isOpen = expandedIdx === idx;
                return (
                  <div
                    key={topic.q}
                    className="rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-[#0B1221]"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedIdx(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold text-[#101B33] dark:text-white cursor-pointer"
                    >
                      <span>{topic.q}</span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 shrink-0 text-[#5A677D] transition-transform ${
                          isOpen ? "rotate-90 text-[#3478F6]" : ""
                        }`}
                      />
                    </button>
                    {isOpen ? (
                      <div className="border-t border-slate-100 px-3 py-2 text-[11px] leading-relaxed text-[#5A677D] dark:border-slate-800 dark:text-slate-300">
                        {topic.a}
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {filteredTopics.length === 0 ? (
                <p className="py-3 text-center text-xs text-[#5A677D]">
                  No matching help topic found.
                </p>
              ) : null}
            </div>

            {/* Footer Shortcuts */}
            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800">
              <span className="inline-flex items-center gap-1 font-semibold text-[#16A36A]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero-Login Platform
              </span>
              <div className="flex items-center gap-3 font-semibold">
                <a
                  href="#faq"
                  onClick={() => setOpen(false)}
                  className="text-[#3478F6] hover:underline"
                >
                  Full FAQ
                </a>
                <Link
                  href="/contact"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-[#101B33] hover:text-[#3478F6] dark:text-slate-200"
                >
                  <Mail className="h-3 w-3" />
                  Support
                </Link>
              </div>
            </div>
            {CONTACT_EMAIL ? (
              <div className="text-center text-[10px] text-[#5A677D] dark:text-slate-400">
                Contact: {CONTACT_EMAIL}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle Help and FAQ Assistant"
        className="hidden sm:inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#101B33] px-4 py-2.5 text-xs font-bold text-white shadow-lg ring-1 ring-white/15 transition hover:bg-[#3478F6] cursor-pointer"
      >
        <HelpCircle className="h-4 w-4 text-[#60A5FA]" />
        <span>{open ? "Close Help" : "Help & FAQ"}</span>
      </button>
    </div>
  );
}
