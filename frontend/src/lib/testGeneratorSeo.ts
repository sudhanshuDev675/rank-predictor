export interface TestGeneratorSeoSpec {
  slug: string;
  examCode: string;
  title: string;
  h1: string;
  description: string;
  rankPredictorHref: string;
  rankPredictorLabel: string;
  collegePredictorHref?: string;
  collegePredictorLabel?: string;
  highlights: string[];
  faqs: Array<{ question: string; answer: string }>;
}

export const TEST_GENERATOR_SEO_SPECS: readonly TestGeneratorSeoSpec[] = [
  {
    slug: "ai-test-paper-generator",
    examCode: "jee_main",
    title: "ExamRank AI Test Paper Generator — Your Exam, 10 Mock Tests Daily for ₹49/month",
    h1: "Your Exam. Your AI Preparation. Just ₹49/month.",
    description:
      "Choose your competitive examination and generate up to 10 personalized mock tests every day with verified answer keys, detailed solutions, online CBT scoring & A4 PDFs.",
    rankPredictorHref: "/exams",
    rankPredictorLabel: "Explore Free Rank Predictors",
    collegePredictorHref: "/college-predictor",
    collegePredictorLabel: "Open Free College Predictor",
    highlights: [
      "One Exam. One Affordable Subscription (₹49/month) — Choose any 1 exam from JEE, NEET, GATE CS/ECE/EE, CAT, CLAT, UPSC, CUET, UGC NET or SSC CGL",
      "Up to 10 newly generated AI + Question Bank mock tests per day, resetting daily at midnight IST",
      "Clean A4 printable PDFs (Question Paper, Answer Key, Detailed Solutions, Combined Copy) in Single & Two-Column layouts",
      "Online CBT Mock Engine with autosave, analytics & Mistake Notebook spaced repetition",
    ],
    faqs: [
      {
        question: "Can I try the AI Test Paper Generator before subscribing?",
        answer:
          "Yes. Any visitor can launch a verified 5-question demonstration paper free without registration, preview KaTeX math rendering, test the online interface, and download sample A4 PDFs.",
      },
      {
        question: "How does the ₹49/month ExamRank AI Pro subscription work?",
        answer:
          "One student holds one active examination subscription at ₹49/month (INR) for their chosen competitive exam, including up to 10 newly generated mock tests per day (resetting at midnight IST). Free rank predictors and college predictors remain 100% free.",
      },
      {
        question: "Can I switch examinations later?",
        answer:
          "Yes. Your current exam stays active through the end of your paid billing cycle, and you can schedule a switch to another examination for your next billing period cleanly from Student Dashboard.",
      },
    ],
  },
  {
    slug: "jee-main-test-paper-generator",
    examCode: "jee_main",
    title: "JEE Main AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "JEE Main AI Mock Test & NTA-Pattern Practice Generator",
    description:
      "Generate personalized JEE Main mock tests, chapter-wise questions, detailed solutions and performance analytics with ExamRank AI Pro for ₹49/month.",
    rankPredictorHref: "/jee-main-rank-predictor",
    rankPredictorLabel: "JEE Main Rank Predictor",
    collegePredictorHref: "/jee-main-college-predictor",
    collegePredictorLabel: "JEE Main College Predictor (NIT/IIIT)",
    highlights: [
      "Physics, Chemistry & Mathematics NCERT Class 11/12 aligned chapters",
      "Single-correct MCQ (+4/-1) and Numerical Value questions rendered cleanly with KaTeX",
      "Sets A–D shuffling with automatic position locking for 'All of the above' / 'None of the above'",
    ],
    faqs: [
      {
        question: "Are generated JEE Main papers calibrated with negative marking?",
        answer:
          "Yes. Standard +4 / -1 marking applies to MCQs, and configurable numerical rules apply cleanly during online scoring and PDF export.",
      },
    ],
  },
  {
    slug: "jee-advanced-test-paper-generator",
    examCode: "jee_adv",
    title: "JEE Advanced AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "JEE Advanced AI Test Paper Generator (Multiple-Correct, Numerical & Passages)",
    description:
      "Generate personalized JEE Advanced mock tests, multi-concept chapters, partial marking drills, detailed solutions and analytics for ₹49/month.",
    rankPredictorHref: "/jee-advanced-rank-predictor",
    rankPredictorLabel: "JEE Advanced Rank Predictor",
    collegePredictorHref: "/jee-advanced-college-predictor",
    collegePredictorLabel: "IIT College Predictor",
    highlights: [
      "Supports single-correct, multiple-correct with strict JEE Advanced partial marking, and numerical stems",
      "Passage comprehension groups keep stimulus paragraphs and child questions contiguous",
    ],
    faqs: [
      {
        question: "Does the online mock engine support partial marking for Multiple-Correct MCQs?",
        answer:
          "Yes. Partial marks are awarded when all selected choices are correct without selecting any incorrect option, matching JEE Advanced marking mechanics.",
      },
    ],
  },
  {
    slug: "neet-test-paper-generator",
    examCode: "neet_ug",
    title: "NEET UG AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "NEET UG AI Mock Test & NCERT Chapter-Wise Practice Generator",
    description:
      "Generate personalized NEET UG mock tests for Botany, Zoology, Physics & Chemistry with detailed solutions and performance analytics for ₹49/month.",
    rankPredictorHref: "/neet-rank-predictor",
    rankPredictorLabel: "NEET UG Rank Predictor",
    collegePredictorHref: "/neet-college-predictor",
    collegePredictorLabel: "NEET UG Medical College Predictor",
    highlights: [
      "Botany, Zoology, Physics & Chemistry NCERT unit filtering",
      "Assertion-Reason, Statement-Based, Match the Following & Single-Correct MCQ support",
    ],
    faqs: [
      {
        question: "Does NEET practice include Botany and Zoology separately?",
        answer:
          "Yes. Physics, Chemistry, Botany, and Zoology are selectable independently or combined into multi-subject mock sets.",
      },
    ],
  },
  {
    slug: "gate-cs-test-paper-generator",
    examCode: "gate_cs",
    title: "GATE CS AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "GATE Computer Science (CS) AI Mock Test & NAT Practice Generator",
    description:
      "Generate personalized GATE CS mock tests covering Aptitude, Engineering Math, Algorithms, OS, DBMS & TOC with NAT tolerance scoring for ₹49/month.",
    rankPredictorHref: "/gate-cs-rank-predictor",
    rankPredictorLabel: "GATE CS Rank Predictor",
    highlights: [
      "General Aptitude, Discrete & Engineering Math, and Core CS subjects",
      "Supports MCQ, Multiple-Select (MSQ) and Numerical Answer Type (NAT) tolerance scoring",
    ],
    faqs: [
      {
        question: "Are NAT questions scored with numerical tolerance?",
        answer:
          "Yes. Numerical answers validate against configured exact values and precision tolerances on the server.",
      },
    ],
  },
  {
    slug: "gate-ece-test-paper-generator",
    examCode: "gate_ece",
    title: "GATE ECE AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "GATE Electronics & Communication (ECE) AI Mock Test Generator",
    description:
      "Generate personalized GATE ECE mock tests for Signals, Analog, Digital, Control & Communications with 10 tests daily for ₹49/month.",
    rankPredictorHref: "/gate-ece-rank-predictor",
    rankPredictorLabel: "GATE ECE Rank Predictor",
    highlights: [
      "Covers General Aptitude, Engineering Mathematics, Analog/Digital Circuits & Electromagnetics",
      "Clean KaTeX engineering equations & printable two-column A4 sheets",
    ],
    faqs: [
      {
        question: "What does a GATE ECE subscription include for ₹49/month?",
        answer:
          "Selecting GATE ECE unlocks up to 10 newly generated GATE ECE mock tests per day (resetting at midnight IST), detailed solutions, NAT validation, A4 PDFs, analytics, and your Mistake Notebook.",
      },
    ],
  },
  {
    slug: "gate-ee-test-paper-generator",
    examCode: "gate_ee",
    title: "GATE EE AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "GATE Electrical Engineering (EE) AI Mock Test Generator",
    description:
      "Generate personalized GATE EE mock tests across Machines, Power Systems, Power Electronics & Control Systems for ₹49/month.",
    rankPredictorHref: "/gate-ee-rank-predictor",
    rankPredictorLabel: "GATE EE Rank Predictor",
    highlights: [
      "Supports Circuits, Electrical Machines, Power Systems, Control & Measurements",
      "Server-verified numerical calculations and detailed solution walkthroughs",
    ],
    faqs: [
      {
        question: "Can I generate topic-specific Electrical Machines or Power Systems drills?",
        answer:
          "Yes. Select Core EE and pick specific chapters or custom difficulty splits in Step 2 of the builder.",
      },
    ],
  },
  {
    slug: "cat-mock-test-generator",
    examCode: "cat",
    title: "CAT AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "CAT Mock Test & Sectional Practice Generator (VARC, DILR, QA)",
    description:
      "Generate personalized CAT mock tests featuring RC passages, DILR sets, Quantitative Ability MCQs and TITA questions — up to 10 tests daily for ₹49/month.",
    rankPredictorHref: "/cat-percentile-predictor",
    rankPredictorLabel: "CAT Percentile Predictor",
    highlights: [
      "Passage-grouped Reading Comprehension and DILR datasets stay contiguous",
      "Dedicated Type-In-The-Answer (TITA) input with zero negative marking",
    ],
    faqs: [
      {
        question: "How are DILR and RC passages grouped in generated tests?",
        answer:
          "All questions linked to a shared passage or data table are kept strictly contiguous in both the online runner and printable A4 PDFs.",
      },
    ],
  },
  {
    slug: "clat-mock-test-generator",
    examCode: "clat_ug",
    title: "CLAT UG AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "CLAT UG AI Mock Test & Passage-Based Practice Generator",
    description:
      "Generate personalized CLAT UG mock tests for Legal Reasoning, Logical Reasoning, Reading Comprehension, GK & Quant — 10 tests daily for ₹49/month.",
    rankPredictorHref: "/clat-rank-predictor",
    rankPredictorLabel: "CLAT UG Rank Predictor",
    highlights: [
      "Passage-first Legal & Critical Reasoning groups with clean formatting",
      "Time-sensitive GK/Legal statements enforce dated source verification before publication",
    ],
    faqs: [
      {
        question: "Does ExamRank verify time-sensitive Legal and Current Affairs questions?",
        answer:
          "Yes. Current affairs and legal claims require dated authoritative source references in our validation pipeline.",
      },
    ],
  },
  {
    slug: "upsc-test-paper-generator",
    examCode: "upsc_prelims",
    title: "UPSC Prelims AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "UPSC Civil Services Prelims (GS-I) AI Mock Test Generator",
    description:
      "Generate personalized UPSC Prelims mock tests with statement-based GS-I questions, bilingual Hindi/English PDFs & detailed solutions for ₹49/month.",
    rankPredictorHref: "/upsc-prelims-rank-predictor",
    rankPredictorLabel: "UPSC Prelims Rank Predictor",
    highlights: [
      "Supports modern UPSC multi-statement ('Only one pair', 'Both 1 and 2') question structures",
      "Hindi Devanagari & English Unicode A4 PDF exports",
    ],
    faqs: [
      {
        question: "Are statement-based and pair-matching UPSC questions supported?",
        answer:
          "Yes. Statement-based and match-the-following types are first-class formats alongside standard UPSC GS marking.",
      },
    ],
  },
  {
    slug: "cuet-test-paper-generator",
    examCode: "cuet_ug",
    title: "CUET UG AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "CUET UG AI Mock Test Generator (Language, Domains & General Test)",
    description:
      "Generate personalized CUET UG domain, comprehension and General Test mock papers with instant scoring & detailed solutions for ₹49/month.",
    rankPredictorHref: "/cuet-ug-rank-predictor",
    rankPredictorLabel: "CUET UG Percentile Predictor",
    highlights: [
      "NCERT Class 12 Domain subjects, Reading Comprehension & General Test coverage",
      "Standard CUET +5 / -1 marking configuration support",
    ],
    faqs: [
      {
        question: "Can I adjust marks per question to +5 and negative marks to -1?",
        answer:
          "Yes. In Step 2 you can set exact +5 / -1 marking or select Official-Pattern Mode once verified.",
      },
    ],
  },
  {
    slug: "ugc-net-test-paper-generator",
    examCode: "ugc_net",
    title: "UGC NET AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "UGC NET Paper 1 & Subject Mock Test Generator",
    description:
      "Generate personalized UGC NET Paper 1 Teaching & Research Aptitude mock tests with detailed solutions & analytics — 10 tests daily for ₹49/month.",
    rankPredictorHref: "/ugc-net-rank-predictor",
    rankPredictorLabel: "UGC NET Percentile Predictor",
    highlights: [
      "Paper 1 Teaching, Research Aptitude, Data Interpretation & Indian Logic",
      "Zero negative marking scoring parity (+2 / 0)",
    ],
    faqs: [
      {
        question: "Does UGC NET scoring disable negative marking cleanly?",
        answer:
          "Yes. Set negative marking to 0 in Custom Practice or use the verified UGC NET pattern rules.",
      },
    ],
  },
  {
    slug: "ssc-cgl-test-paper-generator",
    examCode: "ssc_cgl",
    title: "SSC CGL AI Mock Test Generator — 10 Tests Daily for ₹49/month",
    h1: "SSC CGL Tier-1 & Tier-2 AI Mock Test Generator",
    description:
      "Generate personalized SSC CGL Tier-1 & Tier-2 mock tests for Quant, Reasoning, GK & English with bilingual PDFs — 10 tests daily for ₹49/month.",
    rankPredictorHref: "/ssc-cgl-rank-predictor",
    rankPredictorLabel: "SSC CGL Rank Predictor",
    highlights: [
      "Covers Reasoning, Quantitative Aptitude, English Comprehension & Static GK",
      "Fast timed CBT drills & A4 two-column printable sheets",
    ],
    faqs: [
      {
        question: "Can I practice bilingual English & Hindi papers for SSC CGL?",
        answer:
          "Yes. Select Hindi or English in the Test Builder; A4 PDFs bundle Devanagari Noto fonts cleanly.",
      },
    ],
  },
];

const SPEC_BY_SLUG = new Map(TEST_GENERATOR_SEO_SPECS.map((s) => [s.slug, s]));
const SPEC_BY_EXAM = new Map(
  TEST_GENERATOR_SEO_SPECS.filter((s) => s.slug !== "ai-test-paper-generator").map((s) => [s.examCode, s])
);

export function getTestGeneratorSpecBySlug(slug: string): TestGeneratorSeoSpec | undefined {
  return SPEC_BY_SLUG.get(slug.toLowerCase());
}

export function getTestGeneratorPathForExam(examId: string): string {
  const spec = SPEC_BY_EXAM.get(examId);
  return spec ? `/${spec.slug}` : "/ai-test-paper-generator";
}

export function getAllTestGeneratorSlugs(): string[] {
  return TEST_GENERATOR_SEO_SPECS.map((s) => s.slug);
}
