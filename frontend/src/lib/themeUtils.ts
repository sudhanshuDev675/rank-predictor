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
    name: "indigo",
    hex: "#4f46e5",
    softHex: "#eef2ff",
    borderHex: "#c7d2fe",
    badgeBg: "bg-indigo-100",
    badgeText: "text-indigo-700",
  },
  {
    name: "emerald",
    hex: "#059669",
    softHex: "#ecfdf5",
    borderHex: "#a7f3d0",
    badgeBg: "bg-emerald-100",
    badgeText: "text-emerald-700",
  },
  {
    name: "violet",
    hex: "#7c3aed",
    softHex: "#f5f3ff",
    borderHex: "#ddd6fe",
    badgeBg: "bg-violet-100",
    badgeText: "text-violet-700",
  },
  {
    name: "amber",
    hex: "#d97706",
    softHex: "#fffbeb",
    borderHex: "#fde68a",
    badgeBg: "bg-amber-100",
    badgeText: "text-amber-800",
  },
  {
    name: "rose",
    hex: "#e11d48",
    softHex: "#fff1f2",
    borderHex: "#fecdd3",
    badgeBg: "bg-rose-100",
    badgeText: "text-rose-700",
  },
  {
    name: "cyan",
    hex: "#0891b2",
    softHex: "#ecfeff",
    borderHex: "#a5f3fc",
    badgeBg: "bg-cyan-100",
    badgeText: "text-cyan-700",
  },
];

const EXAM_SECONDARY_ACCENTS: Record<string, string> = {
  "#2563eb": "#7c3aed", // JEE Blue -> Indigo/Violet
  "#059669": "#0d9488", // NEET Emerald -> Teal
  "#b45309": "#e11d48", // UPSC Amber -> Warm Rose/Saffron
  "#0284c7": "#2563eb", // CUET Sky -> Royal Blue
  "#7c3aed": "#ec4899", // CAT Violet -> Fuchsia
  "#dc2626": "#f97316", // SSC Coral -> Orange
  "#db2777": "#9333ea", // CLAT Rose -> Purple
  "#4f46e5": "#06b6d4", // GATE Indigo -> Cyan
  "#ea580c": "#dc2626", // JEE Adv Flame -> Crimson
  "#0d9488": "#2563eb", // UGC NET Teal -> Royal Blue
};

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(79, 70, 229, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getExamSecondaryAccent(primaryHex: string): string {
  const key = primaryHex.trim().toLowerCase();
  return EXAM_SECONDARY_ACCENTS[key] ?? "#6366f1";
}

export function getExamGradient(primaryHex: string): string {
  const primary = primaryHex || "#4f46e5";
  const secondary = getExamSecondaryAccent(primary);
  return `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`;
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
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      dotColor: "#e11d48",
    };
  }
  if (difficultyIndex >= 0.12) {
    return {
      label: "Slightly Hard",
      hint: "Mild upward normalization adjustment",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
      dotColor: "#d97706",
    };
  }
  if (difficultyIndex <= -0.15) {
    return {
      label: "Scoring / Easy",
      hint: "Higher raw marks needed per percentile",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      dotColor: "#059669",
    };
  }
  return {
    label: "Balanced Baseline",
    hint: "Reference difficulty paper",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    dotColor: "#0284c7",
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
      label: "Top 0.1% Elite League",
      className: "bg-amber-300/25 text-amber-100 border-amber-200/40",
    };
  }
  if (rawTotal >= profile.top_1_percent_marks) {
    return {
      label: "Top 1% Contender",
      className: "bg-emerald-300/25 text-emerald-50 border-emerald-200/40",
    };
  }
  if (rawTotal >= profile.top_10_percent_marks) {
    return {
      label: "Top 10% Strong",
      className: "bg-sky-300/25 text-sky-50 border-sky-200/40",
    };
  }
  if (rawTotal >= profile.median_marks) {
    return {
      label: "Above Median",
      className: "bg-white/20 text-white border-white/30",
    };
  }
  return {
    label: "Building Score",
    className: "bg-white/15 text-white/90 border-white/25",
  };
}
