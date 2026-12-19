import type { ReviewedSampleQuestionItem } from "@/components/test-studio/ReviewedSampleShowcase";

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
  educationalGuide?: string;
  sampleQuestions?: ReviewedSampleQuestionItem[];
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
    educationalGuide:
      "Every generated paper starts from our verified, deduplicated question bank before optionally calling AI batch generators, validating numerical calculations deterministically via SymPy, and logging unverified questions to an admin review queue.",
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
    educationalGuide:
      "Effective JEE Main prep separates high-yield Physics mechanics & electrostatics drills from speed-driven Chemistry & Coordinate/Calculus practice. Build custom 20-question chapter drills or simulate timed NTA-style sets.",
    sampleQuestions: [
      {
        examLabel: "JEE Main",
        examCode: "jee_main",
        subject: "Physics",
        topic: "Kinematics",
        typeLabel: "Single MCQ (+4 / -1)",
        questionText:
          "A particle starts from rest with uniform acceleration $4\\,\\text{m/s}^2$. What distance does it cover in the first $5\\,\\text{s}$?",
        options: [
          { key: "A", text: "25 m" },
          { key: "B", text: "50 m" },
          { key: "C", text: "75 m" },
          { key: "D", text: "100 m" },
        ],
        correctAnswerLabel: "B (50 m)",
        solutionText: "Using $s = ut + \\frac{1}{2}at^2$ with $u=0, a=4, t=5$: $s = 0.5 \\times 4 \\times 25 = 50\\,\\text{m}$.",
      },
      {
        examLabel: "JEE Main",
        examCode: "jee_main",
        subject: "Mathematics",
        topic: "Quadratic Equations",
        typeLabel: "Single MCQ (+4 / -1)",
        questionText:
          "If the roots of $x^2 - 7x + 12 = 0$ are $\\alpha$ and $\\beta$, what is the value of $\\alpha^2 + \\beta^2$?",
        options: [
          { key: "A", text: "25" },
          { key: "B", text: "37" },
          { key: "C", text: "49" },
          { key: "D", text: "61" },
        ],
        correctAnswerLabel: "A (25)",
        solutionText: "From Vieta's formulas, $\\alpha + \\beta = 7$ and $\\alpha\\beta = 12$. So $\\alpha^2 + \\beta^2 = 7^2 - 2(12) = 25$.",
      },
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
    educationalGuide:
      "JEE Advanced rewards conceptual combinations (e.g., Rotational Dynamics + Electrostatics or Thermodynamics + Electrochemistry) and rewards partial marking discipline where avoiding even one wrong choice preserves positive score.",
    sampleQuestions: [
      {
        examLabel: "JEE Advanced",
        examCode: "jee_adv",
        subject: "Physics",
        topic: "Rotational Dynamics",
        typeLabel: "Single / Partial MCQ",
        questionText:
          "A uniform solid sphere rolls without slipping on a horizontal surface with translational speed $v$. What is the ratio of its rotational kinetic energy to its total kinetic energy?",
        options: [
          { key: "A", text: "$2/7$" },
          { key: "B", text: "$2/5$" },
          { key: "C", text: "$5/7$" },
          { key: "D", text: "$1/3$" },
        ],
        correctAnswerLabel: "A (2/7)",
        solutionText: "Moment of inertia $I = \\frac{2}{5}MR^2$. Total KE $= \\frac{7}{10}Mv^2$; rotational fraction $= \\frac{2/10}{7/10} = 2/7$.",
      },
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
    educationalGuide:
      "NEET UG prioritizes speed and zero negative-marking erosion across NCERT Class 11 & 12 Botany and Zoology statements alongside fast Physics/Physical Chemistry formula application.",
    sampleQuestions: [
      {
        examLabel: "NEET UG",
        examCode: "neet_ug",
        subject: "Biology",
        topic: "Human Physiology",
        typeLabel: "Single MCQ (+4 / -1)",
        questionText:
          "In a standard electrocardiogram (ECG) of a healthy adult, which wave marks ventricular depolarization?",
        options: [
          { key: "A", text: "P wave" },
          { key: "B", text: "QRS complex" },
          { key: "C", text: "T wave" },
          { key: "D", text: "S-T segment" },
        ],
        correctAnswerLabel: "B (QRS complex)",
        solutionText: "The QRS complex represents electrical depolarization of the ventricles initiating systole.",
      },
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
    educationalGuide:
      "High GATE CS percentiles require accuracy in zero-negative-marking MSQ and NAT problems across Algorithms, Operating Systems, DBMS, and Computer Networks alongside 15-mark General Aptitude speed.",
    sampleQuestions: [
      {
        examLabel: "GATE CS",
        examCode: "gate_cs",
        subject: "Algorithms",
        topic: "Asymptotic Complexity",
        typeLabel: "MCQ (+1 / -0.33)",
        questionText:
          "Using the Master Theorem, what is the asymptotic tight bound of $T(n) = 4T(n/2) + n^2$?",
        options: [
          { key: "A", text: "$\\Theta(n^2)$" },
          { key: "B", text: "$\\Theta(n^2 \\log n)$" },
          { key: "C", text: "$\\Theta(n^3)$" },
          { key: "D", text: "$\\Theta(n \\log n)$" },
        ],
        correctAnswerLabel: "B (Theta(n^2 log n))",
        solutionText: "Since $n^{\\log_2 4} = n^2$ matches $f(n)$, Master Theorem Case 2 gives $\\Theta(n^2 \\log n)$.",
      },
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
    educationalGuide:
      "GATE ECE tests system-level mathematical intuition across Signals & Systems, Control Systems stability criteria, and Network Theorem equivalent circuits alongside solid Analog/Digital fundamentals.",
    sampleQuestions: [
      {
        examLabel: "GATE ECE",
        examCode: "gate_ece",
        subject: "Signals & Systems",
        topic: "Transfer Function & DC Gain",
        typeLabel: "NAT (+2 / 0)",
        questionText:
          "A causal LTI system has transfer function $H(s) = \\frac{s + 2}{(s + 1)(s + 5)}$. Compute its DC gain $H(0)$.",
        correctAnswerLabel: "0.4",
        solutionText: "Substitute $s = 0$: $H(0) = \\frac{2}{1 \\times 5} = 0.4$.",
      },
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
    educationalGuide:
      "Consistent GATE Electrical Engineering scores combine fast Network/Control Systems scoring with deep phasor and per-unit accuracy across Machines, Power Systems, and Power Electronics.",
    sampleQuestions: [
      {
        examLabel: "GATE EE",
        examCode: "gate_ee",
        subject: "Electrical Machines",
        topic: "Induction Motors",
        typeLabel: "NAT (+1 / 0)",
        questionText:
          "A $4$-pole, $50\\,\\text{Hz}$, 3-phase induction motor runs at $1440\\,\\text{rpm}$ at full load. Compute the percentage slip.",
        correctAnswerLabel: "4%",
        solutionText: "$N_s = \\frac{120 \\times 50}{4} = 1500\\,\\text{rpm}$. Slip $= \\frac{1500-1440}{1500} \\times 100 = 4\\%$.",
      },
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
    educationalGuide:
      "CAT rewards smart set selection in DILR, inference-driven VARC passages, and arithmetic/algebra speed in QA where TITA questions carry zero penalty.",
    sampleQuestions: [
      {
        examLabel: "CAT",
        examCode: "cat",
        subject: "Quantitative Ability",
        topic: "Arithmetic & Percentages",
        typeLabel: "TITA (+3 / 0)",
        questionText:
          "A shopkeeper marks an article $40\\%$ above cost price and offers a $25\\%$ discount on the marked price. What is the percentage profit?",
        correctAnswerLabel: "5",
        solutionText: "Let CP $= 100$. MP $= 140$. SP $= 140 \\times 0.75 = 105$, giving $5\\%$ profit.",
      },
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
    educationalGuide:
      "CLAT UG focuses exclusively on reading speed, identifying legal principles inside dense passages without importing outside biases, and rapid quantitative percentage reasoning.",
    sampleQuestions: [
      {
        examLabel: "CLAT UG",
        examCode: "clat_ug",
        subject: "Quantitative Techniques",
        topic: "Ratios & Data Interpretation",
        typeLabel: "MCQ (+1 / -0.25)",
        questionText:
          "In a law firm of 120 associates, the ratio of litigation to corporate counsel is $3:5$. How many corporate counsel are in the firm?",
        options: [
          { key: "A", text: "45" },
          { key: "B", text: "60" },
          { key: "C", text: "75" },
          { key: "D", text: "80" },
        ],
        correctAnswerLabel: "C (75)",
        solutionText: "Corporate share $= \\frac{5}{3+5} \\times 120 = \\frac{5}{8} \\times 120 = 75$.",
      },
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
    educationalGuide:
      "Modern UPSC CSE Prelims GS-I relies on precision statement verification across Constitutional Polity, Monetary Policy, Ecology, and Modern History rather than surface-level elimination.",
    sampleQuestions: [
      {
        examLabel: "UPSC Prelims",
        examCode: "upsc_prelims",
        subject: "Indian Polity",
        topic: "Fundamental Rights",
        typeLabel: "Statement MCQ (+2 / -0.66)",
        questionText:
          "Which Article of the Constitution of India empowers the Supreme Court to issue writs such as Habeas Corpus and Mandamus for enforcement of Fundamental Rights?",
        options: [
          { key: "A", text: "Article 19" },
          { key: "B", text: "Article 32" },
          { key: "C", text: "Article 226" },
          { key: "D", text: "Article 136" },
        ],
        correctAnswerLabel: "B (Article 32)",
        solutionText:
          "Article 32 empowers the Supreme Court to issue writs for Fundamental Rights enforcement (whereas Article 226 applies to High Courts).",
      },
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
    educationalGuide:
      "CUET UG percentiles reward exhaustive NCERT Class 12 line-by-line recall in Domain papers combined with time-bound accuracy in General Test quantitative reasoning.",
    sampleQuestions: [
      {
        examLabel: "CUET UG",
        examCode: "cuet_ug",
        subject: "General Test",
        topic: "Quantitative Reasoning",
        typeLabel: "MCQ (+5 / -1)",
        questionText: "If $15\\%$ of a number $x$ equals $45$, what is $20\\%$ of $x$?",
        options: [
          { key: "A", text: "50" },
          { key: "B", text: "55" },
          { key: "C", text: "60" },
          { key: "D", text: "75" },
        ],
        correctAnswerLabel: "C (60)",
        solutionText: "$x = \\frac{45}{0.15} = 300$, and $20\\%$ of $300 = 60$.",
      },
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
    educationalGuide:
      "JRF qualification in UGC NET heavily depends on scoring 35+ correct answers in Paper 1 (Teaching/Research Aptitude, Communication, DI, Higher Education & Logical Reasoning) with full attempt rate.",
    sampleQuestions: [
      {
        examLabel: "UGC NET",
        examCode: "ugc_net",
        subject: "Paper I",
        topic: "Research Aptitude",
        typeLabel: "MCQ (+2 / 0)",
        questionText:
          "Which sampling method ensures every unit in a finite population has an equal, non-zero independent probability of selection?",
        options: [
          { key: "A", text: "Convenience Sampling" },
          { key: "B", text: "Snowball Sampling" },
          { key: "C", text: "Simple Random Sampling" },
          { key: "D", text: "Quota Sampling" },
        ],
        correctAnswerLabel: "C (Simple Random Sampling)",
        solutionText: "Simple random sampling is a probability method where each element has an equal chance of selection.",
      },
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
    educationalGuide:
      "SSC CGL Tier-1 and Tier-2 reward sub-minute arithmetic mental calculation, Reasoning series/analogy speed, and consistent General Awareness + English Comprehension accuracy.",
    sampleQuestions: [
      {
        examLabel: "SSC CGL",
        examCode: "ssc_cgl",
        subject: "Quantitative Aptitude",
        topic: "Time & Work",
        typeLabel: "MCQ (+2 / -0.5)",
        questionText:
          "Pipe A can fill a tank in $12$ hours and Pipe B can fill it in $15$ hours. Working together, in how many hours can they fill the full tank?",
        options: [
          { key: "A", text: "$6\\frac{2}{3}$ hours" },
          { key: "B", text: "$7\\frac{1}{2}$ hours" },
          { key: "C", text: "$8$ hours" },
          { key: "D", text: "$9$ hours" },
        ],
        correctAnswerLabel: "A (6 2/3 hours)",
        solutionText: "Combined rate $= \\frac{1}{12} + \\frac{1}{15} = \\frac{9}{60} = \\frac{3}{20}$, so time $= \\frac{20}{3} = 6\\frac{2}{3}$ hours.",
      },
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
