"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Mail, MessageSquare, Send } from "lucide-react";

import { CONTACT_EMAIL, GITHUB_REPO_URL } from "@/lib/site";

export function ContactCard() {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("Exam Blueprint / Cutoff Update");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  const formattedMessage = `Topic: ${topic}\nFrom: ${name.trim() || "Visitor"}\n\n${message.trim()}`;

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    if (CONTACT_EMAIL) {
      const subject = encodeURIComponent(`[ExamRankPredictor] ${topic}`);
      const body = encodeURIComponent(formattedMessage);
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
      return;
    }

    try {
      await navigator.clipboard.writeText(formattedMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-5">
      <div className="space-y-4 md:col-span-2">
        <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 dark:border-slate-700 dark:bg-[#16233F]">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#3478F6] dark:text-[#4F8BFF]">
            <Mail className="h-4 w-4" />
            Direct Channels
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
            Reach out for score-distribution updates, new exam blueprint requests, bug reports, or
            advertising &amp; sponsorship inquiries.
          </p>

          {CONTACT_EMAIL ? (
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#101B33] transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
            >
              <Mail className="h-3.5 w-3.5 text-[#3478F6]" />
              {CONTACT_EMAIL}
            </a>
          ) : (
            <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-[11px] text-[#5A677D] ring-1 ring-slate-200 dark:bg-[#0B1221] dark:text-slate-300 dark:ring-slate-700">
              Use the inquiry form alongside or open a GitHub issue to reach our team directly for
              score updates and partnerships.
            </p>
          )}
        </div>

        <a
          href={`${GITHUB_REPO_URL}/issues`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 transition hover:border-[#3478F6] hover:bg-white dark:border-slate-700 dark:bg-[#16233F]"
        >
          <div>
            <div className="text-xs font-bold text-[#101B33] dark:text-white">
              GitHub Feedback &amp; Issues
            </div>
            <div className="mt-0.5 text-[11px] text-[#5A677D] dark:text-slate-400">
              Report bugs or suggest exam updates
            </div>
          </div>
          <ExternalLink className="h-4 w-4 text-[#5A677D] dark:text-slate-400" />
        </a>
      </div>

      <form
        onSubmit={(e) => void handleAction(e)}
        className="space-y-4 rounded-2xl border border-slate-200 bg-[#F5F7FB] p-5 dark:border-slate-700 dark:bg-[#16233F] md:col-span-3"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#101B33] dark:text-white">
          <MessageSquare className="h-4 w-4 text-[#3478F6]" />
          Compose an Inquiry
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="contact-name"
              className="mb-1 block text-xs font-semibold text-[#202B3C] dark:text-slate-200"
            >
              Your Name
            </label>
            <input
              id="contact-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="contact-topic"
              className="mb-1 block text-xs font-semibold text-[#202B3C] dark:text-slate-200"
            >
              Topic
            </label>
            <select
              id="contact-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
            >
              <option>Exam Blueprint / Cutoff Update</option>
              <option>Advertising / Sponsorship Inquiry</option>
              <option>Bug Report or Feature Request</option>
              <option>Privacy / Data Request</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="contact-message"
            className="mb-1 block text-xs font-semibold text-[#202B3C] dark:text-slate-200"
          >
            Message
          </label>
          <textarea
            id="contact-message"
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share exam feedback, score updates, or sponsorship details..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
          />
        </div>

        <button
          type="submit"
          disabled={!message.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {CONTACT_EMAIL ? (
            <>
              <Send className="h-3.5 w-3.5" />
              Open in Email Client
            </>
          ) : copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied Message to Clipboard
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Formatted Inquiry
            </>
          )}
        </button>
      </form>
    </div>
  );
}
