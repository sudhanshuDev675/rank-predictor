"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Database,
  ExternalLink,
  Filter,
  GraduationCap,
  HelpCircle,
  Info,
  LayoutGrid,
  ListOrdered,
  Loader2,
  Plus,
  Printer,
  Scale,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Table2,
} from "lucide-react";

import { ChoiceListBuilder } from "@/components/ChoiceListBuilder";
import { CollegeComparisonDrawer } from "@/components/CollegeComparisonDrawer";
import { CollegeCutoffChart } from "@/components/CollegeCutoffChart";
import { ApiError } from "@/lib/api";
import {
  fetchCollegeFilters,
  fetchPublishedDatasetVersions,
  predictCollegesApi,
} from "@/lib/collegeApi";
import type {
  ChoiceListEntry,
  CollegeFilterOptions,
  CollegePredictionItem,
  CollegePredictResponse,
  CollegeSortBy,
  DatasetVersionSummary,
  ExamCollegeCode,
  LikelihoodLabel,
} from "@/lib/types";

interface CollegePredictorWorkbenchProps {
  defaultExam?: ExamCollegeCode;
  lockExam?: boolean;
}

const EXAM_TABS: {
  code: ExamCollegeCode;
  title: string;
  subtitle: string;
  rankHelp: string;
}[] = [
  {
    code: "jee_main",
    title: "JEE Main (NIT / IIIT / GFTI)",
    subtitle: "JoSAA & CSAB Special cutoffs",
    rankHelp:
      "JoSAA OPEN seats use CRL Rank; EWS/OBC-NCL/SC/ST/PwD seats use Category Rank. CSAB Special uses CRL Rank for all categories.",
  },
  {
    code: "jee_adv",
    title: "JEE Advanced (IITs)",
    subtitle: "Official JoSAA IIT B.Tech / Dual Degree cutoffs",
    rankHelp:
      "All IIT seats are All-India (AI) — NIT-style Home State quotas do not apply to IITs. Reserved categories use Category Rank.",
  },
  {
    code: "neet_ug",
    title: "NEET UG (Medical & Dental)",
    subtitle: "MCC AIIMS / JIPMER / AIQ / Central / Deemed MBBS & BDS",
    rankHelp:
      "All MCC counselling uses NEET All-India Rank (AIR). NEET qualifying percentile cutoffs are distinct from actual college allotment cutoffs.",
  },
];

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli",
  "Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

function likelihoodBadgeClasses(likelihood: LikelihoodLabel): string {
  switch (likelihood) {
    case "Safe":
      return "bg-emerald-50 text-[#16A36A] ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70";
    case "Moderate":
      return "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70";
    case "Ambitious":
      return "bg-orange-50 text-orange-700 ring-1 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-800/70";
    default:
      return "bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700";
  }
}

function formatInr(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Data unavailable";
  return `₹${value.toLocaleString("en-IN")}`;
}

export function CollegePredictorWorkbench({
  defaultExam = "jee_main",
  lockExam = false,
}: CollegePredictorWorkbenchProps) {
  const searchParams = useSearchParams();

  const [examCode, setExamCode] = useState<ExamCollegeCode>(() => {
    const p = searchParams.get("exam");
    if (!lockExam && (p === "jee_main" || p === "jee_adv" || p === "neet_ug")) {
      return p;
    }
    return defaultExam;
  });

  // Scenario transfer from Rank Predictor
  const fromRankPredictor = searchParams.get("fromRankPredictor") === "1";
  const scenarioCrl = {
    optimistic: Number(searchParams.get("optCrl")) || null,
    expected: Number(searchParams.get("expCrl")) || null,
    conservative: Number(searchParams.get("consCrl")) || null,
  };
  const scenarioCat = {
    optimistic: Number(searchParams.get("optCat")) || null,
    expected: Number(searchParams.get("expCat")) || null,
    conservative: Number(searchParams.get("consCat")) || null,
  };
  const hasRankScenarios = Boolean(
    scenarioCrl.optimistic && scenarioCrl.expected && scenarioCrl.conservative,
  );
  const [activeScenario, setActiveScenario] = useState<
    "optimistic" | "expected" | "conservative" | "manual"
  >(hasRankScenarios ? "expected" : "manual");

  // Multi-step UI state
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Inputs
  const [crlRank, setCrlRank] = useState<string>(
    () => searchParams.get("crl") || (scenarioCrl.expected ? String(scenarioCrl.expected) : ""),
  );
  const [categoryRank, setCategoryRank] = useState<string>(
    () => searchParams.get("catRank") || (scenarioCat.expected ? String(scenarioCat.expected) : ""),
  );
  const [category, setCategory] = useState<string>(() => {
    const raw = (searchParams.get("cat") || "OPEN").toUpperCase();
    if (raw === "GEN" || raw === "GENERAL" || raw === "UR") return "OPEN";
    if (raw === "OBC" || raw === "OBC_NCL") return "OBC-NCL";
    if (raw === "GEN-EWS") return "EWS";
    return ["OPEN", "EWS", "OBC-NCL", "SC", "ST"].includes(raw) ? raw : "OPEN";
  });
  const [isPwd, setIsPwd] = useState<boolean>(() => searchParams.get("pwd") === "1");
  const [gender, setGender] = useState<"Gender-Neutral" | "Female-only">(() =>
    searchParams.get("gender") === "Female-only" ? "Female-only" : "Gender-Neutral",
  );
  const [homeState, setHomeState] = useState<string>(() => searchParams.get("hs") || "");
  const [authority, setAuthority] = useState<string>(() => searchParams.get("auth") || "ALL");
  const [quota, setQuota] = useState<string>(() => searchParams.get("quota") || "ALL");
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  const [preferredInstitute, setPreferredInstitute] = useState<string>("");
  const [selectedCollegeTypes, setSelectedCollegeTypes] = useState<string[]>([]);
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [counsellingYear, setCounsellingYear] = useState<string>("");
  const [roundNumber, setRoundNumber] = useState<string>("");
  const [maxFeeInr, setMaxFeeInr] = useState<string>("");
  const [maxNirfRank, setMaxNirfRank] = useState<string>("");
  const [includeUnlikely, setIncludeUnlikely] = useState<boolean>(false);
  const [includeOpenSeats, setIncludeOpenSeats] = useState<boolean>(true);
  const [sortBy, setSortBy] = useState<CollegeSortBy>("likelihood");
  const [page, setPage] = useState<number>(1);

  // Filter metadata + dataset provenance
  const [filters, setFilters] = useState<CollegeFilterOptions | null>(null);
  const [versions, setVersions] = useState<DatasetVersionSummary[]>([]);
  const [loadingFilters, setLoadingFilters] = useState<boolean>(false);
  const [branchSearch, setBranchSearch] = useState<string>("");

  // Prediction execution & result controls
  const [loadingPredict, setLoadingPredict] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<CollegePredictResponse | null>(null);
  const [likelihoodFilter, setLikelihoodFilter] = useState<"ALL" | LikelihoodLabel>("ALL");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [expandedChartId, setExpandedChartId] = useState<number | null>(null);
  const [shortlisted, setShortlisted] = useState<CollegePredictionItem[]>([]);
  const [choices, setChoices] = useState<ChoiceListEntry[]>([]);
  const [activeBottomTab, setActiveBottomTab] = useState<"results" | "choices">("results");
  const [shareCopied, setShareCopied] = useState<boolean>(false);
  const [autoRanDeepLink, setAutoRanDeepLink] = useState<boolean>(false);

  const activeExamMeta = useMemo(
    () => EXAM_TABS.find((t) => t.code === examCode) ?? EXAM_TABS[0],
    [examCode],
  );

  // Load filters & provenance whenever exam changes
  useEffect(() => {
    let cancelled = false;
    setLoadingFilters(true);
    Promise.all([
      fetchCollegeFilters(examCode).catch(() => null),
      fetchPublishedDatasetVersions(examCode).catch(() => []),
    ])
      .then(([f, v]) => {
        if (cancelled) return;
        setFilters(f);
        setVersions(v);
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters(false);
      });
    return () => {
      cancelled = true;
    };
  }, [examCode]);

  const handleExamSwitch = (nextExam: ExamCollegeCode) => {
    if (lockExam || nextExam === examCode) return;
    setExamCode(nextExam);
    setAuthority("ALL");
    setQuota("ALL");
    setSelectedBranches([]);
    setSelectedCollegeTypes([]);
    setSelectedStates([]);
    setCounsellingYear("");
    setRoundNumber("");
    setResponse(null);
    setPage(1);
    setStep(1);
  };

  const applyScenario = (mode: "optimistic" | "expected" | "conservative") => {
    setActiveScenario(mode);
    const nextCrl = scenarioCrl[mode];
    const nextCat = scenarioCat[mode];
    if (nextCrl) setCrlRank(String(nextCrl));
    if (nextCat && category !== "OPEN") setCategoryRank(String(nextCat));
  };

  const runPrediction = useCallback(
    async (targetPage = 1, overrideCrl?: string, overrideCatRank?: string) => {
      const crlNum = Number(overrideCrl ?? crlRank);
      const catNum = Number(overrideCatRank ?? categoryRank);
      const hasValidCrl = Number.isInteger(crlNum) && crlNum >= 1;
      const hasValidCat = Number.isInteger(catNum) && catNum >= 1;

      if (!hasValidCrl && !hasValidCat) {
        setError("Enter a valid All-India Rank (CRL) or Category Rank (1 or higher).");
        return;
      }

      if (examCode !== "neet_ug" && category !== "OPEN" && !hasValidCat && authority !== "CSAB") {
        // Still allow because engine uses category or CRL fallback with notice, OR warn politely
      }

      setLoadingPredict(true);
      setError(null);
      setPage(targetPage);

      try {
        const res = await predictCollegesApi({
          examination_code: examCode,
          crl_rank: hasValidCrl ? crlNum : null,
          category_rank: hasValidCat ? catNum : null,
          category,
          is_pwd: isPwd,
          gender,
          home_state: homeState.trim() || null,
          authority: authority !== "ALL" ? authority : null,
          quota: quota !== "ALL" ? quota : null,
          preferred_branches: selectedBranches.length > 0 ? selectedBranches : null,
          preferred_institute: preferredInstitute.trim() || null,
          college_types: selectedCollegeTypes.length > 0 ? selectedCollegeTypes : null,
          preferred_states: selectedStates.length > 0 ? selectedStates : null,
          counselling_year: counsellingYear ? Number(counsellingYear) : null,
          round_number: roundNumber ? Number(roundNumber) : null,
          max_fee_inr: maxFeeInr ? Number(maxFeeInr) : null,
          max_nirf_rank: maxNirfRank ? Number(maxNirfRank) : null,
          include_unlikely: includeUnlikely || likelihoodFilter === "Unlikely",
          include_open_seats: includeOpenSeats,
          sort_by: sortBy,
          page: targetPage,
          page_size: 40,
        });
        setResponse(res);
        setStep(3);
        setActiveBottomTab("results");
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.detail
            : "Unable to connect to the College Predictor service.",
        );
      } finally {
        setLoadingPredict(false);
      }
    },
    [
      authority,
      category,
      categoryRank,
      counsellingYear,
      crlRank,
      examCode,
      gender,
      homeState,
      includeOpenSeats,
      includeUnlikely,
      isPwd,
      likelihoodFilter,
      maxFeeInr,
      maxNirfRank,
      preferredInstitute,
      quota,
      roundNumber,
      selectedBranches,
      selectedCollegeTypes,
      selectedStates,
      sortBy,
    ],
  );

  // Auto-run once if deep-linked with rank params
  useEffect(() => {
    if (autoRanDeepLink) return;
    if (searchParams.get("crl") || searchParams.get("catRank")) {
      setAutoRanDeepLink(true);
      void runPrediction(1);
    }
  }, [autoRanDeepLink, runPrediction, searchParams]);

  const toggleShortlist = (item: CollegePredictionItem) => {
    setShortlisted((prev) => {
      if (prev.some((x) => x.ocr_id === item.ocr_id)) {
        return prev.filter((x) => x.ocr_id !== item.ocr_id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), item];
      }
      return [...prev, item];
    });
  };

  const addToChoiceList = (item: CollegePredictionItem) => {
    const key = `${item.institution_id}-${item.programme_id}-${item.quota}-${item.counselling_authority}`;
    setChoices((prev) => {
      if (prev.some((c) => c.key === key)) return prev;
      return [
        ...prev,
        {
          key,
          institution_id: item.institution_id,
          programme_id: item.programme_id,
          college_name: item.college_name,
          college_type: item.college_type,
          city: item.city,
          state: item.state,
          course_or_branch: item.course_or_branch,
          branch_group: item.branch_group,
          authority: item.counselling_authority,
          quota: item.quota,
          category: item.category,
          seat_pool: item.seat_pool,
          counselling_year: item.counselling_year,
          counselling_round: item.counselling_round,
          opening_rank: item.opening_rank,
          closing_rank: item.closing_rank,
          likelihood: item.likelihood,
          annual_tuition_fee_inr: item.annual_tuition_fee_inr,
          nirf_rank: item.nirf_rank,
          source_url: item.source_url,
        },
      ];
    });
  };

  const copyShareUrl = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("exam", examCode);
    if (crlRank) url.searchParams.set("crl", crlRank);
    if (categoryRank) url.searchParams.set("catRank", categoryRank);
    url.searchParams.set("cat", category);
    if (isPwd) url.searchParams.set("pwd", "1");
    else url.searchParams.delete("pwd");
    url.searchParams.set("gender", gender);
    if (homeState) url.searchParams.set("hs", homeState);
    if (authority !== "ALL") url.searchParams.set("auth", authority);
    // Strip scenario/personal flags for clean sharing
    url.searchParams.delete("fromRankPredictor");
    await navigator.clipboard.writeText(url.toString());
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2200);
  };

  const filteredBranches = useMemo(() => {
    const all = filters?.branches ?? [];
    if (!branchSearch.trim()) return all;
    const q = branchSearch.trim().toLowerCase();
    return all.filter((b) => b.toLowerCase().includes(q));
  }, [filters, branchSearch]);

  const visibleResults = useMemo(() => {
    if (!response) return [];
    if (likelihoodFilter === "ALL") return response.results;
    return response.results.filter((r) => r.likelihood === likelihoodFilter);
  }, [response, likelihoodFilter]);

  const roundOptions = useMemo(() => {
    if (!filters) return [];
    const yr = counsellingYear ? Number(counsellingYear) : null;
    const seen = new Set<number>();
    return filters.rounds
      .filter((r) => (yr ? r.year === yr : true) && (authority !== "ALL" ? r.authority_code === authority : true))
      .filter((r) => {
        if (seen.has(r.round_number)) return false;
        seen.add(r.round_number);
        return true;
      })
      .sort((a, b) => a.round_number - b.round_number);
  }, [filters, counsellingYear, authority]);

  const totalPages = response ? Math.max(1, Math.ceil(response.total_matches / response.page_size)) : 1;

  return (
    <div className="space-y-6">
      {/* Zero-Login & Authenticity Trust Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-4 py-3 text-xs text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <ShieldCheck className="h-4 w-4 text-[#16A36A]" />
            No Signup or Phone Number Required • 100% Free
          </span>
          <span className="hidden text-emerald-700/60 sm:inline">|</span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Database className="h-3.5 w-3.5 text-[#3478F6]" />
            Verified Official Historical Cutoffs (JoSAA, CSAB, MCC &amp; NIRF)
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void copyShareUrl()}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-900 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200"
          >
            {shareCopied ? <Check className="h-3.5 w-3.5 text-[#16A36A]" /> : <Share2 className="h-3.5 w-3.5" />}
            {shareCopied ? "Link Copied" : "Share Results"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-900 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Save PDF
          </button>
        </div>
      </div>

      {/* Rank Predictor Scenario Transfer Banner */}
      {fromRankPredictor ? (
        <div className="rounded-2xl border border-[#3478F6]/30 bg-white p-4 shadow-sm dark:border-[#3478F6]/40 dark:bg-[#111C33]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                <Sparkles className="h-4 w-4" />
                Imported Estimated Rank From Your Rank Predictor Result
              </div>
              <p className="mt-0.5 text-xs text-[#5A677D] dark:text-slate-400">
                Note: The rank pre-filled below is a <strong>statistical prediction estimate</strong>, not an official NTA / IIT / MCC scorecard rank. Switch between Best-Case, Expected, and Conservative rank scenarios or type your official rank directly.
              </p>
            </div>
            {hasRankScenarios ? (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "optimistic", label: `Best-Case P10 (#${scenarioCrl.optimistic?.toLocaleString("en-IN")})` },
                    { key: "expected", label: `Expected P50 (#${scenarioCrl.expected?.toLocaleString("en-IN")})` },
                    { key: "conservative", label: `Conservative P90 (#${scenarioCrl.conservative?.toLocaleString("en-IN")})` },
                  ] as const
                ).map((sc) => (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => {
                      applyScenario(sc.key);
                      const crlVal = scenarioCrl[sc.key];
                      const catVal = scenarioCat[sc.key];
                      if (crlVal) {
                        void runPrediction(1, String(crlVal), category !== "OPEN" && catVal ? String(catVal) : undefined);
                      }
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      activeScenario === sc.key
                        ? "bg-[#3478F6] text-white shadow-sm"
                        : "border border-slate-200 bg-[#F5F7FB] text-[#202B3C] hover:border-[#3478F6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Exam Switcher Tabs (unless locked on dedicated SEO route) */}
      {!lockExam ? (
        <div className="no-print grid gap-3 sm:grid-cols-3">
          {EXAM_TABS.map((t) => {
            const active = examCode === t.code;
            return (
              <button
                key={t.code}
                type="button"
                onClick={() => handleExamSwitch(t.code)}
                className={`rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-[#3478F6] bg-white shadow-sm ring-2 ring-[#3478F6]/20 dark:border-[#4F8BFF] dark:bg-[#111C33]"
                    : "border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-800 dark:bg-[#111C33]/60 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#101B33] dark:text-white">{t.title}</span>
                  <GraduationCap
                    className={`h-4 w-4 shrink-0 ${active ? "text-[#3478F6]" : "text-slate-400"}`}
                  />
                </div>
                <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">{t.subtitle}</p>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Main Predictor Card with Multi-Step Progress */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-[#111C33]">
        {/* Stepper */}
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            {[
              { id: 1 as const, label: "1. Rank & Category" },
              { id: 2 as const, label: "2. Quota & Preferences" },
              { id: 3 as const, label: "3. Results & Choice List" },
            ].map((s, idx) => (
              <div key={s.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (s.id === 3 && !response) return;
                    setStep(s.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition ${
                    step === s.id
                      ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                      : step > s.id
                      ? "bg-emerald-50 text-[#16A36A] dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-[#F5F7FB] text-[#5A677D] dark:bg-slate-900 dark:text-slate-400"
                  }`}
                >
                  {step > s.id ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                  {s.label}
                </button>
                {idx < 2 ? <ChevronRight className="h-3.5 w-3.5 text-slate-400" /> : null}
              </div>
            ))}
          </div>

          <span className="text-[11px] font-medium text-[#5A677D] dark:text-slate-400">
            {loadingFilters
              ? "Syncing counselling metadata..."
              : filters
              ? `${filters.years.length} historical year(s) indexed`
              : "Counselling database ready"}
          </span>
        </div>

        {/* Rule Callout */}
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2.5 text-xs text-[#202B3C] dark:border-slate-800 dark:bg-[#0B1221] dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3478F6]" />
          <span>{activeExamMeta.rankHelp}</span>
        </div>

        {/* Step 1 Fields */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="flex items-center gap-1 text-xs font-semibold text-[#101B33] dark:text-slate-200">
              {examCode === "neet_ug" ? "NEET All-India Rank (AIR)" : "All-India Rank (CRL)"}
              <span
                title="Common Rank List / overall All-India Rank on your official scorecard or rank estimate."
                className="cursor-help text-slate-400"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </span>
            </label>
            <input
              type="number"
              min={1}
              max={5000000}
              placeholder={examCode === "jee_adv" ? "e.g. 4200" : examCode === "neet_ug" ? "e.g. 18500" : "e.g. 24500"}
              value={crlRank}
              onChange={(e) => {
                setCrlRank(e.target.value);
                setActiveScenario("manual");
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {examCode !== "neet_ug" ? (
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[#101B33] dark:text-slate-200">
                Category Rank (Optional for OPEN)
                <span
                  title="Required for JoSAA EWS, OBC-NCL, SC, ST & PwD reserved seats. CSAB Special uses CRL Rank for all categories."
                  className="cursor-help text-slate-400"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </span>
              </label>
              <input
                type="number"
                min={1}
                max={2000000}
                disabled={category === "OPEN" && !isPwd}
                placeholder={category === "OPEN" && !isPwd ? "Not used for OPEN" : "e.g. 3800"}
                value={categoryRank}
                onChange={(e) => {
                  setCategoryRank(e.target.value);
                  setActiveScenario("manual");
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-[#101B33] focus:border-[#3478F6] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-950"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                NEET Marks (Optional reference)
              </label>
              <input
                type="number"
                min={-180}
                max={720}
                placeholder="e.g. 645 / 720"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
              Reservation Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="OPEN">OPEN (General / UR)</option>
              <option value="EWS">GEN-EWS</option>
              <option value="OBC-NCL">OBC-NCL</option>
              <option value="SC">SC</option>
              <option value="ST">ST</option>
            </select>
          </div>

          <div className="flex flex-col justify-between">
            <div>
              <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                Gender / Seat Pool
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "Gender-Neutral" | "Female-only")}
                disabled={examCode === "neet_ug"}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="Gender-Neutral">Gender-Neutral</option>
                <option value="Female-only">Female (Eligible for Female-only + Neutral)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Step 1 Secondary Toggles */}
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#202B3C] dark:text-slate-300">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={isPwd}
              onChange={(e) => setIsPwd(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#3478F6] focus:ring-[#3478F6]"
            />
            PwD Benchmark Disability Quota
          </label>
          {category !== "OPEN" ? (
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={includeOpenSeats}
                onChange={(e) => setIncludeOpenSeats(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#3478F6] focus:ring-[#3478F6]"
              />
              Also show Open/General seats via CRL Rank
            </label>
          ) : null}
        </div>

        {/* Step 2: Quota & Preferences */}
        {step >= 2 || true ? (
          <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
                <Filter className="h-3.5 w-3.5 text-[#3478F6]" />
                Counselling Authority, Home State / Domicile &amp; Preferences
              </div>
              {step === 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-[#3478F6] hover:underline"
                >
                  Confirm Quota Step →
                </button>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {examCode !== "jee_adv" ? (
                <div>
                  <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                    {examCode === "neet_ug" ? "Domicile State / UT" : "Home State (State of Eligibility)"}
                  </label>
                  <select
                    value={homeState}
                    onChange={(e) => setHomeState(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">All India / Skip Home State</option>
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                  Counselling Authority
                </label>
                <select
                  value={authority}
                  onChange={(e) => setAuthority(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="ALL">All Available Authorities</option>
                  {(filters?.authorities ?? []).map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                  {examCode === "neet_ug" &&
                  !(filters?.authorities ?? []).some((a) => a.code === "STATE_MEDICAL") ? (
                    <option value="STATE_MEDICAL">State Medical Counselling Authority</option>
                  ) : null}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                  Seat Quota
                </label>
                <select
                  value={quota}
                  onChange={(e) => setQuota(e.target.value)}
                  disabled={examCode === "jee_adv"}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="ALL">
                    {examCode === "jee_adv" ? "All-India (AI — IIT Rule)" : "All Eligible Quotas"}
                  </option>
                  {(filters?.quotas ?? []).map((q) => (
                    <option key={q.code} value={q.code}>
                      {q.code} — {q.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                    Year
                  </label>
                  <select
                    value={counsellingYear}
                    onChange={(e) => {
                      setCounsellingYear(e.target.value);
                      setRoundNumber("");
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Latest</option>
                    {(filters?.years ?? []).map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                    Round
                  </label>
                  <select
                    value={roundNumber}
                    onChange={(e) => setRoundNumber(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Final</option>
                    {roundOptions.map((r) => (
                      <option key={r.round_number} value={String(r.round_number)}>
                        R{r.round_number}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Searchable Branch & Institute Preferences */}
            <div className="mt-4 grid gap-4 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                  Preferred Institute Name (Optional)
                </label>
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={
                      examCode === "jee_adv"
                        ? "Search IIT Bombay, IIT Delhi..."
                        : examCode === "neet_ug"
                        ? "Search AIIMS, JIPMER, Maulana Azad..."
                        : "Search NIT Trichy, IIIT Hyderabad..."
                    }
                    value={preferredInstitute}
                    onChange={(e) => setPreferredInstitute(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="lg:col-span-4">
                <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                  Annual Tuition Fee Cap &amp; NIRF Rank Limit
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    step={25000}
                    placeholder="Max ₹/yr (e.g. 250000)"
                    value={maxFeeInr}
                    onChange={(e) => setMaxFeeInr(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={300}
                    placeholder="Max NIRF Rank (e.g. 50)"
                    value={maxNirfRank}
                    onChange={(e) => setMaxNirfRank(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-[#101B33] dark:text-slate-200">
                  Sort Order
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as CollegeSortBy)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="likelihood">Admission Likelihood</option>
                  <option value="closing_rank">Closing Rank (Lowest First)</option>
                  <option value="nirf">Verified NIRF Rank</option>
                  <option value="fees">Annual Tuition Fee (Low to High)</option>
                </select>
              </div>
            </div>

            {/* Searchable Branch Pill Selector + Institute Types */}
            {filters ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#101B33] dark:text-slate-200">
                      Branches / Courses ({selectedBranches.length || "All"})
                    </label>
                    <input
                      type="text"
                      placeholder="Filter branches..."
                      value={branchSearch}
                      onChange={(e) => setBranchSearch(e.target.value)}
                      className="w-40 rounded-lg border border-slate-200 bg-[#F5F7FB] px-2.5 py-1 text-[11px] text-[#101B33] focus:border-[#3478F6] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="mt-1.5 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-[#F5F7FB] p-2 dark:border-slate-800 dark:bg-[#0B1221]">
                    {filteredBranches.map((br) => {
                      const active = selectedBranches.includes(br);
                      return (
                        <button
                          key={br}
                          type="button"
                          onClick={() =>
                            setSelectedBranches((prev) =>
                              prev.includes(br) ? prev.filter((x) => x !== br) : [...prev, br],
                            )
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? "bg-[#3478F6] text-white"
                              : "bg-white text-[#202B3C] hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          }`}
                        >
                          {br}
                        </button>
                      );
                    })}
                    {filteredBranches.length === 0 ? (
                      <span className="px-2 py-1 text-[11px] text-slate-400">No branches matched.</span>
                    ) : null}
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <label className="text-xs font-semibold text-[#101B33] dark:text-slate-200">
                    College Types &amp; Locations ({selectedCollegeTypes.length || "All"})
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] p-2 dark:border-slate-800 dark:bg-[#0B1221]">
                    {filters.college_types.map((ct) => {
                      const active = selectedCollegeTypes.includes(ct);
                      return (
                        <button
                          key={ct}
                          type="button"
                          onClick={() =>
                            setSelectedCollegeTypes((prev) =>
                              prev.includes(ct) ? prev.filter((x) => x !== ct) : [...prev, ct],
                            )
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                              : "bg-white text-[#202B3C] hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          }`}
                        >
                          {ct}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : null}

        <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#5A677D] dark:text-slate-400">
            <input
              type="checkbox"
              checked={includeUnlikely}
              onChange={(e) => setIncludeUnlikely(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#3478F6]"
            />
            Include Unlikely cutoffs beyond reach band
          </label>

          <button
            type="button"
            disabled={loadingPredict}
            onClick={() => void runPrediction(1)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#2563EB] disabled:opacity-60"
          >
            {loadingPredict ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Matching Historical Cutoffs...
              </>
            ) : (
              <>
                <Building2 className="h-4 w-4" />
                Predict My Colleges
              </>
            )}
          </button>
        </div>
      </section>

      {/* Loading Skeleton */}
      {loadingPredict && !response ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-[#111C33]/70"
            />
          ))}
        </div>
      ) : null}

      {/* Prediction Results & Choice Builder */}
      {response ? (
        <section className="space-y-5">
          {/* Notices / State Data Unavailability */}
          {response.notices.map((notice, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/35 dark:text-amber-200"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{notice}</span>
            </div>
          ))}

          {/* Top Bar: Summary Counts + Tabs (Results vs Choice List) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveBottomTab("results")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeBottomTab === "results"
                    ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                    : "bg-[#F5F7FB] text-[#202B3C] dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                Predicted Colleges ({response.total_matches})
              </button>
              <button
                type="button"
                onClick={() => setActiveBottomTab("choices")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeBottomTab === "choices"
                    ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                    : "bg-[#F5F7FB] text-[#202B3C] dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" />
                Choice List Builder ({choices.length})
              </button>
            </div>

            {activeBottomTab === "results" ? (
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "ALL", label: `All (${response.total_matches})` },
                    { key: "Safe", label: `Safe (${response.counts_by_likelihood.Safe ?? 0})` },
                    { key: "Moderate", label: `Moderate (${response.counts_by_likelihood.Moderate ?? 0})` },
                    { key: "Ambitious", label: `Ambitious (${response.counts_by_likelihood.Ambitious ?? 0})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setLikelihoodFilter(chip.key)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      likelihoodFilter === chip.key
                        ? "bg-[#3478F6] text-white"
                        : "bg-[#F5F7FB] text-[#5A677D] hover:bg-slate-200/70 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}

                <div className="ml-1 flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setViewMode("cards")}
                    aria-label="Card view"
                    className={`rounded-md p-1.5 ${
                      viewMode === "cards"
                        ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                        : "text-slate-500"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    aria-label="Table view"
                    className={`rounded-md p-1.5 ${
                      viewMode === "table"
                        ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                        : "text-slate-500"
                    }`}
                  >
                    <Table2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {activeBottomTab === "choices" ? (
            <ChoiceListBuilder
              choices={choices}
              onChange={setChoices}
              availableBranches={filters?.branches ?? []}
              availableStates={filters?.states ?? []}
              availableCollegeTypes={filters?.college_types ?? []}
            />
          ) : visibleResults.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-[#111C33]">
              <p className="text-sm font-bold text-[#101B33] dark:text-white">
                No matching cutoffs found for this filter combination
              </p>
              <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
                Try clearing branch/institute/fee filters, checking &ldquo;Include Unlikely cutoffs&rdquo;, or verifying whether State Medical Quota data is imported yet for your state.
              </p>
            </div>
          ) : viewMode === "cards" ? (
            <div className="space-y-4">
              {visibleResults.map((item) => {
                const isShortlisted = shortlisted.some((s) => s.ocr_id === item.ocr_id);
                const choiceKey = `${item.institution_id}-${item.programme_id}-${item.quota}-${item.counselling_authority}`;
                const inChoices = choices.some((c) => c.key === choiceKey);
                const chartOpen = expandedChartId === item.ocr_id;

                return (
                  <article
                    key={item.ocr_id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 dark:border-slate-800 dark:bg-[#111C33] dark:hover:border-slate-700"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${likelihoodBadgeClasses(
                              item.likelihood,
                            )}`}
                          >
                            {item.likelihood}
                          </span>
                          <span className="rounded-md bg-[#F5F7FB] px-2 py-0.5 text-[11px] font-bold text-[#101B33] dark:bg-slate-800 dark:text-slate-200">
                            {item.college_type}
                          </span>
                          <span className="text-xs font-medium text-[#5A677D] dark:text-slate-400">
                            {item.city}, {item.state}
                          </span>
                          {item.nirf_rank ? (
                            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#3478F6] dark:bg-blue-950/50 dark:text-blue-300">
                              NIRF #{item.nirf_rank} ({item.nirf_year})
                            </span>
                          ) : null}
                        </div>

                        <h3 className="text-base font-extrabold text-[#101B33] sm:text-lg dark:text-white">
                          {item.college_name}
                        </h3>
                        <p className="text-sm font-semibold text-[#3478F6] dark:text-[#4F8BFF]">
                          {item.course_or_branch}
                        </p>
                      </div>

                      <div className="no-print flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedChartId(chartOpen ? null : item.ocr_id)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            chartOpen
                              ? "border-[#3478F6] bg-[#3478F6]/10 text-[#3478F6]"
                              : "border-slate-200 text-[#202B3C] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          }`}
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          Cutoff Chart
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleShortlist(item)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            isShortlisted
                              ? "border-[#3478F6] bg-[#3478F6] text-white"
                              : "border-slate-200 text-[#202B3C] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          }`}
                        >
                          <Scale className="h-3.5 w-3.5" />
                          {isShortlisted ? "Shortlisted" : "Compare"}
                        </button>
                        <button
                          type="button"
                          onClick={() => addToChoiceList(item)}
                          disabled={inChoices}
                          className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                            inChoices
                              ? "bg-emerald-50 text-[#16A36A] dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-[#101B33] text-white hover:bg-[#1c2f59] dark:bg-[#3478F6]"
                          }`}
                        >
                          {inChoices ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                          {inChoices ? "In Choice List" : "Choice List"}
                        </button>
                      </div>
                    </div>

                    {/* Key Metrics Grid */}
                    <div className="mt-4 grid gap-3 rounded-xl border border-slate-100 bg-[#F5F7FB] p-3.5 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-[#0B1221]">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
                          Your Applicable Rank
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-[#101B33] dark:text-white">
                          #{item.user_applicable_rank.toLocaleString("en-IN")}
                        </div>
                        <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                          {item.rank_type} Rank
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
                          {item.counselling_year} Round {item.counselling_round} Cutoff
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-[#101B33] dark:text-white">
                          #{item.opening_rank.toLocaleString("en-IN")} – #{item.closing_rank.toLocaleString("en-IN")}
                        </div>
                        <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                          Opening – Closing
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
                          Authority / Quota / Pool
                        </div>
                        <div className="mt-0.5 text-xs font-bold text-[#101B33] dark:text-white">
                          {item.counselling_authority} • {item.quota} • {item.category}
                        </div>
                        <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                          {item.seat_pool}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
                          Annual Tuition Fee
                        </div>
                        <div className="mt-0.5 text-xs font-bold text-[#101B33] dark:text-white">
                          {formatInr(item.annual_tuition_fee_inr)}
                        </div>
                        <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                          Median Salary: {formatInr(item.median_salary_inr)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#5A677D] dark:text-slate-400">
                          Prior Years (Closing)
                        </div>
                        <div className="mt-0.5 font-mono text-xs font-semibold text-[#202B3C] dark:text-slate-200">
                          {item.previous_year_cutoffs.length > 0
                            ? item.previous_year_cutoffs
                                .slice(0, 3)
                                .map((h) => `${h.year}:#${h.closing_rank.toLocaleString("en-IN")}`)
                                .join(" · ")
                            : "Data unavailable"}
                        </div>
                        <div className="mt-0.5 flex flex-wrap gap-2 text-[11px]">
                          {item.official_website ? (
                            <a
                              href={item.official_website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-[#3478F6] hover:underline"
                            >
                              College Site <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : null}
                          <a
                            href={item.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[#5A677D] hover:underline dark:text-slate-400"
                          >
                            Source <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* Deterministic Explanation */}
                    <p className="mt-3 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                      <strong className="text-[#101B33] dark:text-white">Why matched: </strong>
                      {item.explanation}
                    </p>

                    {chartOpen ? (
                      <div className="mt-4">
                        <CollegeCutoffChart item={item} />
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : (
            /* Responsive Comparison Table View */
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F5F7FB] dark:border-slate-800 dark:bg-[#0B1221]">
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
                    <th className="px-4 py-3">Likelihood</th>
                    <th className="px-4 py-3">College &amp; Location</th>
                    <th className="px-4 py-3">Course / Branch</th>
                    <th className="px-4 py-3">Quota / Cat</th>
                    <th className="px-4 py-3">OR – CR ({response.counselling_year})</th>
                    <th className="px-4 py-3">NIRF / Fee</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleResults.map((item) => {
                    const isShortlisted = shortlisted.some((s) => s.ocr_id === item.ocr_id);
                    return (
                      <tr key={item.ocr_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${likelihoodBadgeClasses(
                              item.likelihood,
                            )}`}
                          >
                            {item.likelihood}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#101B33] dark:text-white">{item.college_name}</div>
                          <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                            {item.college_type} • {item.city}, {item.state}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#202B3C] dark:text-slate-200">
                          {item.course_or_branch}
                        </td>
                        <td className="px-4 py-3 text-[#5A677D] dark:text-slate-300">
                          {item.counselling_authority} • {item.quota} • {item.category}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#101B33] dark:text-white">
                          #{item.opening_rank.toLocaleString("en-IN")} – #{item.closing_rank.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 text-[#202B3C] dark:text-slate-300">
                          <div>{item.nirf_rank ? `NIRF #${item.nirf_rank}` : "NIRF: Data unavailable"}</div>
                          <div className="text-[11px] text-[#5A677D] dark:text-slate-400">
                            {formatInr(item.annual_tuition_fee_inr)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleShortlist(item)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                                isShortlisted
                                  ? "border-[#3478F6] bg-[#3478F6] text-white"
                                  : "border-slate-200 text-[#202B3C] dark:border-slate-700 dark:text-slate-200"
                              }`}
                            >
                              {isShortlisted ? "Added" : "Compare"}
                            </button>
                            <button
                              type="button"
                              onClick={() => addToChoiceList(item)}
                              className="rounded-lg bg-[#101B33] px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-[#3478F6]"
                            >
                              + Choice
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {activeBottomTab === "results" && totalPages > 1 ? (
            <div className="no-print flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-[#111C33]">
              <span className="text-[#5A677D] dark:text-slate-400">
                Page {response.page} of {totalPages} ({response.total_matches} matches)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loadingPredict}
                  onClick={() => void runPrediction(page - 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-45 dark:border-slate-700"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loadingPredict}
                  onClick={() => void runPrediction(page + 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-45 dark:border-slate-700"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}

          {/* Disclaimer */}
          <p className="text-xs leading-relaxed text-[#5A677D] dark:text-slate-400">
            {response.disclaimer}
          </p>
        </section>
      ) : null}

      {/* Official Data Provenance Table */}
      {versions.length > 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#101B33] dark:text-white">
              <Database className="h-4 w-4 text-[#3478F6]" />
              Published Official Cutoff Datasets ({versions.length} round snapshots across{" "}
              {new Set(versions.map((v) => v.counselling_year)).size} year(s))
            </h2>
            <Link href="/disclaimer" className="text-xs font-semibold text-[#3478F6] hover:underline">
              Data Methodology &amp; Disclaimer
            </Link>
          </div>
          <div className="mt-3 max-h-56 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase text-[#5A677D] dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Authority</th>
                  <th className="py-2 pr-3">Year / Round</th>
                  <th className="py-2 pr-3">Records</th>
                  <th className="py-2 pr-3">Official Source</th>
                  <th className="py-2">Last Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {versions.slice(0, 12).map((v) => (
                  <tr key={v.id}>
                    <td className="py-2 pr-3 font-semibold text-[#101B33] dark:text-white">
                      {v.authority_code}
                    </td>
                    <td className="py-2 pr-3 text-[#202B3C] dark:text-slate-300">
                      {v.counselling_year} • Round {v.round_number ?? "All"}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[#202B3C] dark:text-slate-300">
                      {v.record_count.toLocaleString("en-IN")}
                    </td>
                    <td className="py-2 pr-3">
                      <a
                        href={v.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#3478F6] hover:underline"
                      >
                        {v.source_name} <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="py-2 text-[#5A677D] dark:text-slate-400">
                      {v.last_updated_at.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Contextual Exam-Specific AI Test Generator Cross-Promotion */}
      <section className="no-print rounded-2xl border border-blue-200/80 bg-[#F5F7FB] p-5 dark:border-blue-900/40 dark:bg-[#0D1629]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3478F6]">
              <Sparkles className="h-3.5 w-3.5" /> Aiming for a Better Rank in the Next Session?
            </div>
            <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-300">
              Generate up to 10 personalized mock tests daily with verified answer keys, detailed solutions &amp; A4 PDFs for{" "}
              <strong>{EXAM_TABS.find((t) => t.code === examCode)?.title || "your exam"}</strong> at ₹49/month.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/test-generator/pricing?exam=${encodeURIComponent(examCode)}`}
              className="rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-bold text-white hover:bg-blue-600"
            >
              Choose Exam (₹49/mo)
            </Link>
            <Link
              href="/daily-practice"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              Try Daily Practice Challenge
            </Link>
          </div>
        </div>
      </section>

      <CollegeComparisonDrawer
        examinationCode={examCode}
        shortlisted={shortlisted}
        onRemove={(id) => setShortlisted((prev) => prev.filter((x) => x.ocr_id !== id))}
        onClear={() => setShortlisted([])}
      />
    </div>
  );
}
