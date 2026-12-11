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
      const subject = encodeURIComponent(`[Rank Predictor] ${topic}`);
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
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
            <Mail className="h-4 w-4" />
            Direct Channels
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Reach out for score-distribution updates, new exam blueprint requests, bug reports, or
            advertising &amp; sponsorship inquiries.
          </p>

          {CONTACT_EMAIL ? (
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-600 hover:text-white"
            >
              <Mail className="h-3.5 w-3.5" />
              {CONTACT_EMAIL}
            </a>
          ) : (
            <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-[11px] text-slate-600 ring-1 ring-indigo-100">
              Tip for site owner: set{" "}
              <code className="font-mono font-semibold">NEXT_PUBLIC_CONTACT_EMAIL</code> in Vercel
              environment variables to display a direct email button here.
            </p>
          )}
        </div>

        <a
          href={`${GITHUB_REPO_URL}/issues`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/80 p-4 transition hover:border-indigo-300 hover:bg-white"
        >
          <div>
            <div className="text-xs font-bold text-slate-900">GitHub Feedback &amp; Issues</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Report bugs or suggest exam updates
            </div>
          </div>
          <ExternalLink className="h-4 w-4 text-slate-400" />
        </a>
      </div>

      <form
        onSubmit={(e) => void handleAction(e)}
        className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 md:col-span-3"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <MessageSquare className="h-4 w-4 text-indigo-600" />
          Compose an Inquiry
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="contact-name" className="mb-1 block text-xs font-semibold text-slate-700">
              Your Name
            </label>
            <input
              id="contact-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="contact-topic" className="mb-1 block text-xs font-semibold text-slate-700">
              Topic
            </label>
            <select
              id="contact-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option>Exam Blueprint / Cutoff Update</option>
              <option>Advertising / Sponsorship Inquiry</option>
              <option>Bug Report or Feature Request</option>
              <option>Privacy / Data Request</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="contact-message" className="mb-1 block text-xs font-semibold text-slate-700">
            Message
          </label>
          <textarea
            id="contact-message"
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share exam feedback, score updates, or sponsorship details..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={!message.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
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
