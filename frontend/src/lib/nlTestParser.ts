import type { ExamSyllabusTree, StudioExamSummary } from "@/lib/testStudioTypes";

export interface SuggestedPromptChip {
  label: string;
  prompt: string;
  examHint: string;
}

export const SUGGESTED_NL_PROMPTS: SuggestedPromptChip[] = [
  {
    label: "NEET Biology practice",
    prompt: "Create a NEET Biology practice test",
    examHint: "neet_ug",
  },
  {
    label: "Hard JEE Physics",
    prompt: "Practice difficult JEE Physics questions on Current Electricity",
    examHint: "jee_main",
  },
  {
    label: "GATE DBMS test",
    prompt: "Generate a GATE CS DBMS test",
    examHint: "gate_cs",
  },
  {
    label: "CAT Quantitative Aptitude",
    prompt: "Test my CAT quantitative aptitude",
    examHint: "cat",
  },
  {
    label: "Mixed Chemistry revision",
    prompt: "Create a mixed Chemistry revision test",
    examHint: "jee_main",
  },
];

export type BuilderDifficulty = "easy" | "medium" | "hard" | "mixed";
export type BuilderTestType =
  | "chapter_wise"
  | "topic_wise"
  | "subject_wise"
  | "full_mock"
  | "custom_practice";

export interface InterpretedTestConfig {
  examCode: string;
  examShortName: string;
  subjectCode: string; // "all" or exact registry subject code
  subjectName: string;
  chapterCode: string; // "all" or exact syllabus chapter code
  chapterName: string;
  testType: BuilderTestType;
  testTypeLabel: string;
  difficulty: BuilderDifficulty;
  matchedSignals: string[];
  clarificationNote: string | null;
}

const TEST_TYPE_LABELS: Record<BuilderTestType, string> = {
  chapter_wise: "Chapter-wise",
  topic_wise: "Topic-wise",
  subject_wise: "Subject-wise",
  full_mock: "Full-length mock",
  custom_practice: "Personalized practice",
};

const EXAM_PATTERNS: Array<{ code: string; patterns: RegExp[] }> = [
  { code: "jee_adv", patterns: [/\bjee\s*adv(anced)?\b/i, /\biit\s*jee\b/i] },
  { code: "jee_main", patterns: [/\bjee\s*main(s)?\b/i, /\bjee\b/i] },
  {
    code: "neet_ug",
    patterns: [/\bneet(\s*ug)?\b/i, /\bbotany\b/i, /\bzoology\b/i, /\bbiology\b/i, /\bmedical\b/i],
  },
  {
    code: "gate_ece",
    patterns: [/\bgate\s*(ec|ece|electronics)\b/i, /\bsignals\b/i, /\bop-?amp\b/i, /\belectromagnetics\b/i],
  },
  {
    code: "gate_ee",
    patterns: [/\bgate\s*(ee|electrical)\b/i, /\btransformer(s)?\b/i, /\bpower electronics\b/i, /\bbuck converter\b/i],
  },
  {
    code: "gate_cs",
    patterns: [
      /\bgate\s*(cs|cse|computer)?\b/i,
      /\bdbms\b/i,
      /\boperating system(s)?\b/i,
      /\balgorithm(s)?\b/i,
      /\btoc\b/i,
    ],
  },
  {
    code: "cat",
    patterns: [/\bcat\b/i, /\bvarc\b/i, /\bdilr\b/i, /\bquantitative aptitude\b/i, /\btita\b/i, /\bmba\b/i],
  },
  { code: "clat_ug", patterns: [/\bclat\b/i, /\blegal reasoning\b/i, /\blaw\b/i, /\btort\b/i] },
  {
    code: "upsc_prelims",
    patterns: [/\bupsc\b/i, /\bcivil services\b/i, /\bpolity\b/i, /\bmoney bill\b/i],
  },
  { code: "cuet_ug", patterns: [/\bcuet\b/i] },
  { code: "ugc_net", patterns: [/\bugc\s*net\b/i, /\bresearch aptitude\b/i, /\bnyaya\b/i] },
  { code: "ssc_cgl", patterns: [/\bssc\s*cgl\b/i, /\bssc\b/i] },
];

const SUBJECT_SYNONYMS: Array<{ patterns: RegExp[]; codes: string[] }> = [
  { patterns: [/\bphysics\b/i, /\bkinematics\b/i, /\bcurrent electricity\b/i, /\boptics\b/i], codes: ["physics"] },
  { patterns: [/\bchemistry\b/i, /\borganic\b/i, /\binorganic\b/i, /\bph\b/i, /\bthermo\b/i], codes: ["chemistry"] },
  { patterns: [/\bmath(s|ematics)?\b/i, /\bcalculus\b/i, /\bquadratic\b/i, /\bintegral\b/i], codes: ["mathematics"] },
  { patterns: [/\bbotany\b/i, /\bplant\b/i, /\bkrebs\b/i], codes: ["botany"] },
  { patterns: [/\bzoology\b/i, /\banimal\b/i, /\bhuman physiology\b/i, /\bheart\b/i], codes: ["zoology"] },
  { patterns: [/\bbiology\b/i], codes: ["botany", "zoology"] },
  {
    patterns: [/\bdbms\b/i, /\bos\b/i, /\boperating system/i, /\balgorithm/i, /\bnetworks\b/i, /\bcore cs\b/i],
    codes: ["core_cs"],
  },
  { patterns: [/\baptitude\b/i, /\bverbal\b/i], codes: ["general_aptitude", "varc"] },
  { patterns: [/\bquant(itative)?\b/i], codes: ["qa", "quant", "quantitative_techniques"] },
  { patterns: [/\bdilr\b/i, /\bdata interpretation\b/i, /\blogical\b/i], codes: ["dilr", "logical_reasoning", "reasoning"] },
  { patterns: [/\blegal\b/i], codes: ["legal_reasoning"] },
  { patterns: [/\bpolity\b/i, /\bconstitution\b/i], codes: ["polity", "polity_governance"] },
  { patterns: [/\beconom(y|ics)\b/i], codes: ["economy", "economy_current"] },
  { patterns: [/\bhistory\b/i], codes: ["history", "history_culture"] },
  { patterns: [/\bgeography\b/i], codes: ["geography", "geography_env"] },
  { patterns: [/\benglish\b/i], codes: ["english", "english_language", "language"] },
];

/**
 * Deterministic natural-language parser strictly grounded in live registry exams & syllabus trees.
 * Never triggers external AI requests on keystrokes or invents unsupported parameters.
 */
export function interpretNaturalLanguageTestRequest(
  rawPrompt: string,
  exams: StudioExamSummary[],
  fallbackExamCode: string,
  syllabus: ExamSyllabusTree | null
): InterpretedTestConfig {
  const prompt = rawPrompt.trim();
  const matchedSignals: string[] = [];

  // 1. Resolve examination against real registered exams
  let examCode = fallbackExamCode || exams[0]?.code || "jee_main";
  let explicitExamMatched = false;
  for (const rule of EXAM_PATTERNS) {
    if (rule.patterns.some((rx) => rx.test(prompt))) {
      if (exams.length === 0 || exams.some((e) => e.code === rule.code)) {
        examCode = rule.code;
        explicitExamMatched = true;
        matchedSignals.push(`Exam: ${rule.code.toUpperCase()}`);
        break;
      }
    }
  }
  const examObj = exams.find((e) => e.code === examCode);
  const examShortName = examObj?.short_name || examCode.toUpperCase();

  // 2. Resolve difficulty
  let difficulty: BuilderDifficulty = "mixed";
  if (/\b(hard|difficult|tough|challenging|advanced)\b/i.test(prompt)) {
    difficulty = "hard";
    matchedSignals.push("Difficulty: Hard");
  } else if (/\b(easy|beginner|basic|starter|warm\s*-?up)\b/i.test(prompt)) {
    difficulty = "easy";
    matchedSignals.push("Difficulty: Easy");
  } else if (/\b(medium|moderate|standard)\b/i.test(prompt)) {
    difficulty = "medium";
    matchedSignals.push("Difficulty: Medium");
  } else if (/\b(mixed|balanced|revision)\b/i.test(prompt)) {
    difficulty = "mixed";
    matchedSignals.push("Difficulty: Mixed");
  }

  // 3. Resolve test type
  let testType: BuilderTestType = "custom_practice";
  if (/\bfull\s*(-|\s)*(length|syllabus|mock)\b/i.test(prompt)) {
    testType = "full_mock";
    matchedSignals.push("Mode: Full-length mock");
  } else if (/\btopic\b/i.test(prompt)) {
    testType = "topic_wise";
    matchedSignals.push("Mode: Topic-wise");
  } else if (/\bchapter\b/i.test(prompt)) {
    testType = "chapter_wise";
    matchedSignals.push("Mode: Chapter-wise");
  }

  // 4. Resolve subject & chapter strictly within the target syllabus when loaded
  let subjectCode = "all";
  let subjectName = "All Subjects";
  let chapterCode = "all";
  let chapterName = "Mixed Topics";

  if (syllabus && syllabus.examination_code === examCode) {
    const low = prompt.toLowerCase();

    // Exact chapter/topic match first (ignore overly generic subject words like "biology" or "chemistry")
    const GENERIC_CH_WORDS = new Set(["biology", "chemistry", "physics", "mathematics", "maths", "aptitude", "english", "general", "current"]);
    for (const subj of syllabus.subjects) {
      for (const ch of subj.chapters) {
        const chWords = ch.name
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4 && !GENERIC_CH_WORDS.has(w));
        const topicMatch = ch.topics.some((t) =>
          t.name
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .some((w) => w.length >= 5 && !GENERIC_CH_WORDS.has(w) && low.includes(w))
        );
        const chHit = chWords.some((w) => low.includes(w));
        if (chHit || topicMatch || low.includes(ch.name.toLowerCase())) {
          subjectCode = subj.code;
          subjectName = subj.name;
          chapterCode = ch.code;
          chapterName = ch.name;
          if (testType === "custom_practice") testType = "chapter_wise";
          matchedSignals.push(`Chapter: ${ch.name}`);
          break;
        }
      }
      if (chapterCode !== "all") break;
    }

    // Subject match if not yet matched via chapter
    if (subjectCode === "all") {
      for (const syn of SUBJECT_SYNONYMS) {
        if (syn.patterns.some((rx) => rx.test(prompt))) {
          const hitSubj = syllabus.subjects.find(
            (s) => syn.codes.includes(s.code) || syn.codes.some((c) => s.code.includes(c))
          );
          if (hitSubj) {
            subjectCode = hitSubj.code;
            subjectName = hitSubj.name;
            if (testType === "custom_practice") testType = "subject_wise";
            matchedSignals.push(`Subject: ${hitSubj.name}`);
            break;
          }
        }
      }
    }

    if (subjectCode === "all") {
      const directSubj = syllabus.subjects.find((s) => low.includes(s.name.toLowerCase()));
      if (directSubj) {
        subjectCode = directSubj.code;
        subjectName = directSubj.name;
        if (testType === "custom_practice") testType = "subject_wise";
        matchedSignals.push(`Subject: ${directSubj.name}`);
      }
    }
  } else {
    for (const syn of SUBJECT_SYNONYMS) {
      if (syn.patterns.some((rx) => rx.test(prompt))) {
        subjectCode = syn.codes[0];
        subjectName = syn.codes[0].replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        if (testType === "custom_practice") testType = "subject_wise";
        matchedSignals.push(`Subject: ${subjectName}`);
        break;
      }
    }
  }

  let clarificationNote: string | null = null;
  if (prompt && matchedSignals.length === 0) {
    clarificationNote = `No specific exam or subject keyword matched "${prompt}" — using ${examShortName} mixed sample configuration.`;
  } else if (prompt && !explicitExamMatched && subjectCode !== "all") {
    clarificationNote = `Applying ${subjectName} within ${examShortName}. Pick another exam pill if you prefer a different paper.`;
  }

  return {
    examCode,
    examShortName,
    subjectCode,
    subjectName,
    chapterCode,
    chapterName,
    testType,
    testTypeLabel: TEST_TYPE_LABELS[testType],
    difficulty,
    matchedSignals,
    clarificationNote,
  };
}
