export interface SubjectPalette {
  name: string;
  hex: string;
  softHex: string;
  borderHex: string;
  badgeBg: string;
  badgeText: string;
}

const SUBJECT_PALETTES: SubjectPalette[] = [
  {
    name: "blue",
    hex: "#3478f6",
    softHex: "#eff6ff",
    borderHex: "#bfdbfe",
    badgeBg: "bg-blue-50 dark:bg-blue-950/60",
    badgeText: "text-blue-700 dark:text-blue-300",
  },
  {
    name: "emerald",
    hex: "#16a36a",
    softHex: "#ecfdf5",
    borderHex: "#a7f3d0",
    badgeBg: "bg-emerald-50 dark:bg-emerald-950/60",
    badgeText: "text-emerald-700 dark:text-emerald-300",
  },
  {
    name: "navy",
    hex: "#1e3a8a",
    softHex: "#eef2ff",
    borderHex: "#c7d2fe",
    badgeBg: "bg-indigo-50 dark:bg-indigo-950/60",
    badgeText: "text-indigo-700 dark:text-indigo-300",
  },
  {
    name: "amber",
    hex: "#d97706",
    softHex: "#fffbeb",
    borderHex: "#fde68a",
    badgeBg: "bg-amber-50 dark:bg-amber-950/60",
    badgeText: "text-amber-800 dark:text-amber-300",
  },
  {
    name: "rose",
    hex: "#e11d48",
    softHex: "#fff1f2",
    borderHex: "#fecdd3",
    badgeBg: "bg-rose-50 dark:bg-rose-950/60",
    badgeText: "text-rose-700 dark:text-rose-300",
  },
  {
    name: "cyan",
    hex: "#0891b2",
    softHex: "#ecfeff",
    borderHex: "#a5f3fc",
    badgeBg: "bg-cyan-50 dark:bg-cyan-950/60",
    badgeText: "text-cyan-700 dark:text-cyan-300",
  },
];

const EXAM_SECONDARY_ACCENTS: Record<string, string> = {
  "#2563eb": "#1d4ed8",
  "#3478f6": "#1e40af",
  "#059669": "#047857",
  "#b45309": "#92400e",
  "#0284c7": "#1d4ed8",
  "#7c3aed": "#5b21b6",
  "#dc2626": "#b91c1c",
  "#db2777": "#9d174d",
  "#4f46e5": "#3730a3",
  "#ea580c": "#c2410c",
  "#0d9488": "#0f766e",
};

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(52, 120, 246, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getExamSecondaryAccent(primaryHex: string): string {
  const key = primaryHex.trim().toLowerCase();
  return EXAM_SECONDARY_ACCENTS[key] ?? "#101b33";
}

export function getExamGradient(primaryHex: string): string {
  const primary = primaryHex || "#3478f6";
  const secondary = getExamSecondaryAccent(primary);
  return `linear-gradient(135deg, #101b33 0%, ${secondary} 58%, ${primary} 100%)`;
}

export function getSubjectPalette(index: number): SubjectPalette {
  return SUBJECT_PALETTES[index % SUBJECT_PALETTES.length];
}

export interface DifficultyTone {
  label: string;
  hint: string;
  badgeClass: string;
  dotColor: string;
}

export function getShiftDifficultyTone(difficultyIndex: number): DifficultyTone {
  if (difficultyIndex >= 0.35) {
    return {
      label: "Tough Shift",
      hint: "Usually gets positive normalization boost",
      badgeClass:
        "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
      dotColor: "#e11d48",
    };
  }
  if (difficultyIndex >= 0.12) {
    return {
      label: "Slightly Hard",
      hint: "Mild upward normalization adjustment",
      badgeClass:
        "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
      dotColor: "#d97706",
    };
  }
  if (difficultyIndex <= -0.15) {
    return {
      label: "Scoring / Easy",
      hint: "Higher raw marks needed per percentile",
      badgeClass:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
      dotColor: "#16a36a",
    };
  }
  return {
    label: "Balanced Baseline",
    hint: "Reference difficulty paper",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70",
    dotColor: "#3478f6",
  };
}

export interface ScoreTier {
  label: string;
  className: string;
}

export function getScoreTier(
  rawTotal: number,
  profile: {
    median_marks: number;
    top_10_percent_marks: number;
    top_1_percent_marks: number;
    top_0_1_percent_marks: number;
  }
): ScoreTier {
  if (rawTotal >= profile.top_0_1_percent_marks) {
    return {
      label: "Top 0.1% Bracket",
      className: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
    };
  }
  if (rawTotal >= profile.top_1_percent_marks) {
    return {
      label: "Top 1% Bracket",
      className: "bg-emerald-400/20 text-emerald-100 border-emerald-300/35",
    };
  }
  if (rawTotal >= profile.top_10_percent_marks) {
    return {
      label: "Top 10% Bracket",
      className: "bg-blue-400/20 text-blue-100 border-blue-300/35",
    };
  }
  if (rawTotal >= profile.median_marks) {
    return {
      label: "Above Median",
      className: "bg-white/15 text-white border-white/25",
    };
  }
  return {
    label: "Building Score",
    className: "bg-white/10 text-slate-200 border-white/20",
  };
}
