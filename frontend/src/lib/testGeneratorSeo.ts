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
    title: "ExamRank Test Studio — AI Test Paper Generator for JEE, NEET, GATE & More",
    h1: "AI Test Paper Generator for Indian Competitive Examinations",
    description:
      "Create personalized chapter-wise drills, subject tests, full-length mock papers, answer keys, detailed solutions & A4 printable PDFs across 12+ exams for ₹49/month.",
    rankPredictorHref: "/exams",
    rankPredictorLabel: "Explore Free Rank Predictors",
    collegePredictorHref: "/college-predictor",
    collegePredictorLabel: "Open Free College Predictor",
    highlights: [
      "Supports all 12+ exams: JEE Main, JEE Advanced, NEET UG, GATE CS/ECE/EE, CAT, CLAT, UPSC, CUET, UGC NET & SSC CGL",
      "Multi-stage mathematical & schema validation before questions enter papers",
      "Clean A4 printable PDFs (Question Paper, Answer Key, Detailed Solutions, Combined Copy) in Single & Two-Column layouts",
      "Online CBT Mock Engine with autosave, Mistake Notebook spaced repetition & single ₹49/month ExamRank AI Pro access",
    ],
    faqs: [
      {
        question: "Can I try the AI Test Paper Generator before subscribing?",
        answer:
          "Yes. Any visitor can launch a verified 5-question demonstration paper free without registration, preview KaTeX math rendering, test the online interface, and download sample A4 PDFs.",
      },
      {
        question: "How much does ExamRank AI Pro cost?",
        answer:
          "ExamRank AI Pro has a single transparent plan at ₹49/month (INR) covering all 12+ examinations, online mock tests, A4 PDFs, analytics, and the Mistake Notebook.",
      },
    ],
  },
  {
    slug: "jee-main-test-paper-generator",
    examCode: "jee_main",
    title: "JEE Main Test Paper Generator 2027 — NTA Pattern Mock Tests & PDF",
    h1: "JEE Main AI Test Paper & NTA-Style Practice Generator",
    description:
      "Build Physics, Chemistry & Mathematics chapter-wise tests, numerical drills, answer keys & A4 PDFs for JEE Main 2027. Includes free demo paper.",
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
    title: "JEE Advanced Test Paper Generator 2027 — Partial Marking & IIT Mocks",
    h1: "JEE Advanced AI Test Paper Generator (Multiple-Correct, Numerical & Passages)",
    description:
      "Generate multi-concept IIT JEE Advanced practice papers with multiple-correct partial marking (+4/+3/+2/+1/-2), paragraph sets & printable A4 PDFs.",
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
    title: "NEET UG Test Paper Generator 2027 — NCERT Biology, Physics & Chemistry PDF",
    h1: "NEET UG AI Test Paper & NCERT Chapter-Wise Mock Generator",
    description:
      "Generate NCERT-focused Botany, Zoology, Physics & Chemistry practice tests for NEET UG 2027 with assertion-reason, statement MCQs & A4 PDFs.",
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
    title: "GATE CS Test Paper Generator 2027 — Algorithms, OS, DBMS & NAT Mocks",
    h1: "GATE Computer Science (CS) Test Paper & NAT Practice Generator",
    description:
      "Create GATE CS 2027 practice tests covering General Aptitude, Engineering Math, Algorithms, OS, DBMS, TOC, CN & Digital Logic.",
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
    title: "GATE ECE Test Paper Generator 2027 — Signals, Analog, Digital & EMFT",
    h1: "GATE Electronics & Communication (ECE) Test Paper Generator",
    description:
      "Generate GATE ECE 2027 chapter-wise and mock tests for Network Theory, Signals & Systems, Electronic Devices, Analog, Control & Communications.",
    rankPredictorHref: "/gate-ece-rank-predictor",
    rankPredictorLabel: "GATE ECE Rank Predictor",
    highlights: [
      "Covers General Aptitude, Engineering Mathematics, Analog/Digital Circuits & Electromagnetics",
      "Clean KaTeX engineering equations & printable two-column A4 sheets",
    ],
    faqs: [
      {
        question: "Is GATE ECE included in the single ₹49/month plan?",
        answer:
          "Yes. Every examination on ExamRankPredictor is unlocked under the single ₹49/month ExamRank AI Pro plan.",
      },
    ],
  },
  {
    slug: "gate-ee-test-paper-generator",
    examCode: "gate_ee",
    title: "GATE EE Test Paper Generator 2027 — Machines, Power Systems & Control",
    h1: "GATE Electrical Engineering (EE) Test Paper Generator",
    description:
      "Build GATE EE 2027 practice papers across Electric Circuits, Machines, Power Systems, Power Electronics, Control Systems & Measurements.",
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
    title: "CAT Mock Test Generator 2027 — VARC, DILR Sets & QA TITA Practice",
    h1: "CAT Mock Test & Sectional Practice Generator (VARC, DILR, QA)",
    description:
      "Generate CAT 2027 sectional and mixed practice sets featuring Reading Comprehension passages, DILR caselets, Quantitative Ability MCQs and TITA questions.",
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
    title: "CLAT Mock Test Generator 2027 — Legal, Logical & Comprehension Passages",
    h1: "CLAT UG AI Mock Test & Passage-Based Practice Generator",
    description:
      "Create CLAT 2027 practice tests covering Legal Reasoning, Logical Reasoning, English Reading Comprehension, Current Affairs & Quantitative Techniques.",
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
    title: "UPSC Prelims Test Paper Generator 2027 — GS Statement & Elimination Sets",
    h1: "UPSC Civil Services Prelims (GS-I) AI Test Paper Generator",
    description:
      "Build UPSC Prelims 2027 statement-based, assertion-reason, and Polity/Economy/History/Geography/Environment practice papers with bilingual Hindi/English PDFs.",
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
    title: "CUET UG Test Paper Generator 2027 — Domain, Language & General Test PDF",
    h1: "CUET UG AI Test Paper Generator (Language, Domains & General Test)",
    description:
      "Create CUET UG 2027 NCERT Class 12 domain tests, reading comprehension sets, and General Test practice papers with instant online scoring and PDFs.",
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
    title: "UGC NET Test Paper Generator 2027 — Paper 1 Teaching & Research Mocks",
    h1: "UGC NET Paper 1 & Subject Practice Test Generator",
    description:
      "Generate UGC NET 2027 Paper 1 (Teaching & Research Aptitude, DI, ICT, Higher Education) & Paper 2 practice tests with detailed explanations.",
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
    title: "SSC CGL Test Paper Generator 2027 — Quant, Reasoning, GK & English Sets",
    h1: "SSC CGL Tier-1 & Tier-2 Practice Test Paper Generator",
    description:
      "Create SSC CGL 2027 practice tests across Quantitative Aptitude, General Intelligence & Reasoning, General Awareness & English Comprehension.",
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
