export interface ChapterPracticeSpec {
  slug: string;
  examCode: string;
  examName: string;
  subjectName: string;
  chapterCode: string;
  chapterName: string;
  title: string;
  description: string;
  weightageNote: string;
  keyConcepts: string[];
  commonPitfalls: string[];
  sampleQuestion: {
    questionText: string;
    options?: Array<{ key: string; text: string }>;
    answerLabel: string;
    solutionText: string;
  };
  predictorHref: string;
  generatorHref: string;
}

export const CHAPTER_PRACTICE_SPECS: readonly ChapterPracticeSpec[] = [
  {
    slug: "jee-electrostatics",
    examCode: "jee_main",
    examName: "JEE Main & Advanced",
    subjectName: "Physics",
    chapterCode: "electrostatics",
    chapterName: "Electrostatics & Capacitance",
    title: "JEE Electrostatics Practice Questions, Weightage & Mock Tests",
    description:
      "Master Gauss's Law, electric dipole torque, equipotential surfaces & capacitor networks for JEE Main and JEE Advanced with chapter-wise practice tests.",
    weightageNote: "Typically contributes 2–3 questions across Paper 1 shifts.",
    keyConcepts: [
      "Gauss's Law symmetry across spherical, cylindrical & planar charge distributions",
      "Conservative electrostatic field & potential energy of discrete charge assemblies",
      "Dielectric insertion with battery connected vs battery disconnected",
    ],
    commonPitfalls: [
      "Confusing total flux through closed surfaces with electric field value on a surface point.",
      "Forgetting sign conventions when calculating external agent work vs field work.",
    ],
    sampleQuestion: {
      questionText:
        "Two point charges $+4q$ and $-q$ are placed separated by distance $d$ on the x-axis. At what distance from $-q$ (away from $+4q$) is the net electric field zero?",
      options: [
        { key: "A", text: "$d$" },
        { key: "B", text: "$2d$" },
        { key: "C", text: "$d/2$" },
        { key: "D", text: "$3d$" },
      ],
      answerLabel: "A (d)",
      solutionText:
        "Let the point lie at distance $x$ beyond $-q$. Equating magnitudes: $\\frac{4q}{(d+x)^2} = \\frac{q}{x^2} \\Rightarrow d + x = 2x \\Rightarrow x = d$.",
    },
    predictorHref: "/jee-main-rank-predictor",
    generatorHref: "/jee-main-test-paper-generator",
  },
  {
    slug: "jee-rotational-motion",
    examCode: "jee_main",
    examName: "JEE Main & Advanced",
    subjectName: "Physics",
    chapterCode: "rotational_motion",
    chapterName: "Rotational Motion & Moment of Inertia",
    title: "JEE Rotational Motion Practice Problems & Chapter Mock Tests",
    description:
      "Practice parallel & perpendicular axis theorems, rolling without slipping, torque and angular momentum conservation for JEE Physics.",
    weightageNote: "High-discriminator mechanics topic often paired with Work-Energy.",
    keyConcepts: [
      "Moment of inertia calculation using Parallel & Perpendicular Axis Theorems",
      "Angular momentum conservation about an instantaneous pivot without external torque",
      "Pure rolling condition $a = \\alpha R$ and static friction direction on inclines",
    ],
    commonPitfalls: [
      "Assuming static friction always takes its maximum limiting value $\\mu N$ during pure rolling.",
    ],
    sampleQuestion: {
      questionText:
        "A solid uniform cylinder of mass $M$ and radius $R$ rolls without slipping down an incline. What fraction of its total kinetic energy is rotational?",
      options: [
        { key: "A", text: "$1/2$" },
        { key: "B", text: "$1/3$" },
        { key: "C", text: "$2/5$" },
        { key: "D", text: "$2/7$" },
      ],
      answerLabel: "B (1/3)",
      solutionText:
        "For a solid cylinder, $I = \\frac{1}{2}MR^2$. Rotational $K_r = \\frac{1}{4}Mv^2$ and translational $K_t = \\frac{1}{2}Mv^2$, giving $\\frac{K_r}{K_r + K_t} = \\frac{1/4}{3/4} = \\frac{1}{3}$.",
    },
    predictorHref: "/jee-advanced-rank-predictor",
    generatorHref: "/jee-advanced-test-paper-generator",
  },
  {
    slug: "jee-chemical-bonding",
    examCode: "jee_main",
    examName: "JEE Main Chemistry",
    subjectName: "Chemistry",
    chapterCode: "chemical_bonding",
    chapterName: "Chemical Bonding & Molecular Orbitals",
    title: "JEE Chemical Bonding & VSEPR / MOT Practice Questions",
    description:
      "Practice hybridization, VSEPR geometry, dipole moment, hydrogen bonding and Molecular Orbital Theory for JEE Main.",
    weightageNote: "Core inorganic pillar with consistent weightage across nearly every JEE session.",
    keyConcepts: [
      "VSEPR geometry predictions & lone-pair repulsion distortion angles",
      "MOT bond order & paramagnetism in diatomic molecules ($\\text{O}_2$, $\\text{B}_2$, $\\text{C}_2$)",
      "Fajan's rules & lattice vs hydration enthalpy trends",
    ],
    commonPitfalls: [
      "Mixing $s$-$p$ orbital mixing order between molecules lighter than $\\text{O}_2$ vs $\\text{O}_2$/$\\text{F}_2$.",
    ],
    sampleQuestion: {
      questionText:
        "According to Molecular Orbital Theory, which of the following species has a fractional bond order of $2.5$ and is paramagnetic?",
      options: [
        { key: "A", text: "$\\text{N}_2$" },
        { key: "B", text: "$\\text{O}_2^+$" },
        { key: "C", text: "$\\text{O}_2^{2-}$" },
        { key: "D", text: "$\\text{C}_2$" },
      ],
      answerLabel: "B (O2+)",
      solutionText:
        "$\text{O}_2^+$ has 15 electrons, placing 1 electron in $\\pi^*2p$. Bond order $= \\frac{10 - 5}{2} = 2.5$ with one unpaired electron.",
    },
    predictorHref: "/jee-main-rank-predictor",
    generatorHref: "/jee-main-test-paper-generator",
  },
  {
    slug: "jee-definite-integration",
    examCode: "jee_main",
    examName: "JEE Main & Advanced",
    subjectName: "Mathematics",
    chapterCode: "integral_calculus",
    chapterName: "Definite Integration & King's Property",
    title: "JEE Definite Integration Practice Tests & Formulas",
    description:
      "Master King's property, Newton-Leibniz differentiation, periodic integrals and area under curves for JEE Mathematics.",
    weightageNote: "High-yield JEE Mathematics calculus topic tested in MCQs and numerical slots.",
    keyConcepts: [
      "Symmetry identities: $\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx$",
      "Leibniz rule for differentiating integrals with variable limits",
      "Reduction formulas & limit of Riemann sums",
    ],
    commonPitfalls: [
      "Applying $\\int_{-a}^a$ odd/even simplifications without checking continuity on $[-a, a]$.",
    ],
    sampleQuestion: {
      questionText: "Evaluate the definite integral $\\int_0^2 3x^2\\,dx$.",
      options: [
        { key: "A", text: "4" },
        { key: "B", text: "6" },
        { key: "C", text: "8" },
        { key: "D", text: "12" },
      ],
      answerLabel: "C (8)",
      solutionText:
        "The antiderivative is $x^3$, yielding $2^3 - 0^3 = 8$.",
    },
    predictorHref: "/jee-main-rank-predictor",
    generatorHref: "/jee-main-test-paper-generator",
  },
  {
    slug: "neet-genetics-inheritance",
    examCode: "neet_ug",
    examName: "NEET UG Biology",
    subjectName: "Biology (Botany & Zoology)",
    chapterCode: "genetics_inheritance",
    chapterName: "Principles of Inheritance & Molecular Basis",
    title: "NEET UG Genetics & Molecular Inheritance NCERT Practice Tests",
    description:
      "Practice NCERT Mendelian ratios, linkage maps, lac operon, DNA replication & pedigree analysis for NEET UG Biology.",
    weightageNote: "Among the highest-weightage NCERT Class 12 Biology units in NEET UG.",
    keyConcepts: [
      "Incomplete dominance, codominance & multiple allelism (ABO blood groups)",
      "Recombination frequency mapping along eukaryotic chromosomes",
      "Prokaryotic transcription, lac operon regulation & genetic code properties",
    ],
    commonPitfalls: [
      "Confusing template strand ($3' \\to 5'$) vs coding strand ($5' \\to 3'$) polarity during transcription.",
    ],
    sampleQuestion: {
      questionText:
        "In human ABO blood grouping, how many distinct genotypes and phenotypes are possible across alleles $I^A$, $I^B$, and $i$?",
      options: [
        { key: "A", text: "4 genotypes, 4 phenotypes" },
        { key: "B", text: "6 genotypes, 4 phenotypes" },
        { key: "C", text: "6 genotypes, 6 phenotypes" },
        { key: "D", text: "4 genotypes, 6 phenotypes" },
      ],
      answerLabel: "B (6 genotypes, 4 phenotypes)",
      solutionText:
        "Three alleles generate $\\frac{3(3+1)}{2} = 6$ genotypes expressing 4 phenotypes (A, B, AB, and O).",
    },
    predictorHref: "/neet-rank-predictor",
    generatorHref: "/neet-test-paper-generator",
  },
  {
    slug: "neet-human-physiology",
    examCode: "neet_ug",
    examName: "NEET UG Biology",
    subjectName: "Zoology",
    chapterCode: "human_physiology",
    chapterName: "Human Physiology — Breathing, Circulation & Neural Control",
    title: "NEET UG Human Physiology Assertion-Reason & MCQ Practice Tests",
    description:
      "Build timed NEET UG NCERT drills on respiratory volumes, ECG waves, nephron reabsorption and synapse transmission.",
    weightageNote: "Consistently anchors Class 11 Zoology statement-based and assertion-reason MCQs.",
    keyConcepts: [
      "Oxygen-haemoglobin dissociation curve shifts (Bohr effect, $p\\text{CO}_2$, temperature)",
      "Cardiac cycle events, ECG P-QRS-T waveform mapping & stroke volume",
      "Counter-current mechanism & ADH/RAAS regulation of GFR",
    ],
    commonPitfalls: [
      "Mixing vital capacity vs total lung capacity definitions (residual volume inclusion).",
    ],
    sampleQuestion: {
      questionText:
        "Which wave in a standard human electrocardiogram (ECG) represents ventricular depolarization leading to ventricular contraction?",
      options: [
        { key: "A", text: "P wave" },
        { key: "B", text: "QRS complex" },
        { key: "C", text: "T wave" },
        { key: "D", text: "PR interval" },
      ],
      answerLabel: "B (QRS complex)",
      solutionText:
        "P wave indicates atrial depolarization, the QRS complex represents ventricular depolarization, and T wave reflects ventricular repolarization.",
    },
    predictorHref: "/neet-rank-predictor",
    generatorHref: "/neet-test-paper-generator",
  },
  {
    slug: "neet-electrochemistry-kinetics",
    examCode: "neet_ug",
    examName: "NEET UG & JEE",
    subjectName: "Chemistry",
    chapterCode: "electrochemistry",
    chapterName: "Electrochemistry & Nernst Equation",
    title: "NEET & JEE Electrochemistry, Conductance & Nernst Practice",
    description:
      "Solve numericals on Kohlrausch law, cell EMF, Gibbs energy relationship & Faraday electrolysis laws.",
    weightageNote: "Steady Physical Chemistry scoring unit across NEET UG & JEE Main.",
    keyConcepts: [
      "Nernst equation $\\Delta G = -nFE_{\\text{cell}}$ and equilibrium constant $\\log K_c$",
      "Variation of molar conductivity $\\Lambda_m$ with dilution for weak vs strong electrolytes",
      "Faraday's first & second laws of electrolysis equivalents",
    ],
    commonPitfalls: [
      "Using base-$e$ instead of $0.0591/n \\cdot \\log_{10} Q$ at $298\\,\\text{K}$.",
    ],
    sampleQuestion: {
      questionText:
        "If standard reduction potentials at $298\\,\\text{K}$ are $E^\\circ_{\\text{Cu}^{2+}/\\text{Cu}} = +0.34\\,\\text{V}$ and $E^\\circ_{\\text{Zn}^{2+}/\\text{Zn}} = -0.76\\,\\text{V}$, what is $E^\\circ_{\\text{cell}}$ for $\\text{Zn} | \\text{Zn}^{2+} || \\text{Cu}^{2+} | \\text{Cu}$?",
      options: [
        { key: "A", text: "$+0.42\\,\\text{V}$" },
        { key: "B", text: "$+1.10\\,\\text{V}$" },
        { key: "C", text: "$-1.10\\,\\text{V}$" },
        { key: "D", text: "$+0.55\\,\\text{V}$" },
      ],
      answerLabel: "B (+1.10 V)",
      solutionText:
        "$E^\\circ_{\\text{cell}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}} = 0.34 - (-0.76) = +1.10\\,\\text{V}$.",
    },
    predictorHref: "/neet-rank-predictor",
    generatorHref: "/neet-test-paper-generator",
  },
  {
    slug: "gate-cs-algorithms-ds",
    examCode: "gate_cs",
    examName: "GATE CS",
    subjectName: "Algorithms & Data Structures",
    chapterCode: "algorithms",
    chapterName: "Algorithms, Recurrences, Graphs & Dynamic Programming",
    title: "GATE CS Algorithms & Data Structures NAT / MSQ Practice Tests",
    description:
      "Prepare GATE Computer Science asymptotic analysis, Dijkstra/MST, heaps, AVL trees and dynamic programming sets.",
    weightageNote: "Typically forms one of the largest Core CS mark blocks in GATE CS.",
    keyConcepts: [
      "Master Theorem & recursion-tree tight bounds ($\\Theta$, $O$, $\\Omega$)",
      "Shortest paths (Dijkstra, Bellman-Ford), Minimum Spanning Trees & DFS articulation points",
      "Dynamic programming state transitions & amortized stack/table cost",
    ],
    commonPitfalls: [
      "Applying Dijkstra's greedy relaxation directly when negative-weight edges exist.",
    ],
    sampleQuestion: {
      questionText:
        "Using the Master Theorem, what is the tight asymptotic time complexity of the recurrence $T(n) = 4T(n/2) + n^2$?",
      options: [
        { key: "A", text: "$\\Theta(n^2)$" },
        { key: "B", text: "$\\Theta(n^2 \\log n)$" },
        { key: "C", text: "$\\Theta(n^3)$" },
        { key: "D", text: "$\\Theta(n \\log n)$" },
      ],
      answerLabel: "B (Theta(n^2 log n))",
      solutionText:
        "Here $a=4, b=2 \\Rightarrow n^{\\log_2 4} = n^2$. Since $f(n) = \\Theta(n^2)$, Case 2 gives $T(n) = \\Theta(n^2 \\log n)$.",
    },
    predictorHref: "/gate-cs-rank-predictor",
    generatorHref: "/gate-cs-test-paper-generator",
  },
  {
    slug: "gate-cs-operating-systems",
    examCode: "gate_cs",
    examName: "GATE CS",
    subjectName: "Operating Systems",
    chapterCode: "operating_systems",
    chapterName: "CPU Scheduling, Deadlocks, Semaphores & Virtual Memory",
    title: "GATE CS Operating Systems Practice Tests & NAT Problems",
    description:
      "Practice multilevel paging translation, TLB effective access time, Banker's algorithm and fork() process trees for GATE CS.",
    weightageNote: "Reliable GATE CS numerical & MSQ scoring subject.",
    keyConcepts: [
      "Page table size, multi-level paging & TLB Effective Memory Access Time (EMAT)",
      "Counting semaphore invariants & Banker's deadlock-avoidance checks",
      "SRTF/RR Gantt scheduling turnaround and waiting-time NAT problems",
    ],
    commonPitfalls: [
      "Omitting TLB hit memory access overhead for page table walks on a TLB miss.",
    ],
    sampleQuestion: {
      questionText:
        "A paging system uses a $32$-bit virtual address space and $4\\,\\text{KB}$ ($2^{12}$ byte) pages. How many bits are used for the Virtual Page Number (VPN)?",
      answerLabel: "20",
      solutionText:
        "Page offset requires $\\log_2(4096) = 12$ bits. Remaining VPN bits $= 32 - 12 = 20$.",
    },
    predictorHref: "/gate-cs-rank-predictor",
    generatorHref: "/gate-cs-test-paper-generator",
  },
  {
    slug: "gate-ece-signals-systems",
    examCode: "gate_ece",
    examName: "GATE ECE",
    subjectName: "Signals & Systems",
    chapterCode: "signals_systems",
    chapterName: "LTI Systems, Laplace, Z-Transform & Fourier Analysis",
    title: "GATE ECE Signals & Systems Practice Tests & Convolution Numericals",
    description:
      "Practice ROC properties, BIBO stability, sampling theorem, DTFT/DFT and LTI impulse responses for GATE ECE.",
    weightageNote: "Foundational GATE ECE topic supporting Analog & Communication Systems.",
    keyConcepts: [
      "Linearity, time-invariance, causality & BIBO stability via Region of Convergence (ROC)",
      "Nyquist sampling rate & aliasing bounds for modulated signals",
      "Parseval's energy/power relations in Fourier domain",
    ],
    commonPitfalls: [
      "Forgetting that a causal LTI system need not be stable unless ROC includes the $j\\omega$-axis (or unit circle $|z|=1$).",
    ],
    sampleQuestion: {
      questionText:
        "A causal LTI system has transfer function $H(s) = \\frac{s+2}{(s+1)(s+5)}$. Is this system BIBO stable? Evaluate the DC gain $H(0)$.",
      answerLabel: "0.4",
      solutionText:
        "All poles ($s=-1,-5$) lie in the left half-plane so the causal system is BIBO stable; DC gain $H(0) = \\frac{2}{1 \\times 5} = 0.4$.",
    },
    predictorHref: "/gate-ece-rank-predictor",
    generatorHref: "/gate-ece-test-paper-generator",
  },
  {
    slug: "gate-ee-electrical-machines",
    examCode: "gate_ee",
    examName: "GATE EE",
    subjectName: "Electrical Machines",
    chapterCode: "electrical_machines",
    chapterName: "Transformers, Induction Motors & Synchronous Machines",
    title: "GATE EE Electrical Machines Mock Tests & Phasor Numericals",
    description:
      "Master transformer equivalent circuits, maximum efficiency, induction motor torque-slip curves & synchronous V-curves for GATE EE.",
    weightageNote: "Core high-weightage GATE Electrical Engineering subject.",
    keyConcepts: [
      "Transformer per-unit impedance, voltage regulation & all-day efficiency",
      "Three-phase induction motor slip at maximum torque & rotor copper loss relation",
      "Synchronous generator armature reaction & stability angle",
    ],
    commonPitfalls: [
      "Evaluating induction motor rotor copper loss without accounting for air-gap power $P_g$.",
    ],
    sampleQuestion: {
      questionText:
        "A $4$-pole, $50\\,\\text{Hz}$, 3-phase induction motor runs at $1440\\,\\text{rpm}$ at full load. Compute the percentage slip.",
      answerLabel: "4",
      solutionText:
        "Synchronous speed $N_s = \\frac{120 \\times 50}{4} = 1500\\,\\text{rpm}$. Slip $s = \\frac{1500 - 1440}{1500} \\times 100 = 4\\%$.",
    },
    predictorHref: "/gate-ee-rank-predictor",
    generatorHref: "/gate-ee-test-paper-generator",
  },
];

const CHAPTER_BY_SLUG = new Map(CHAPTER_PRACTICE_SPECS.map((c) => [c.slug, c]));

export function getChapterPracticeBySlug(slug: string): ChapterPracticeSpec | undefined {
  return CHAPTER_BY_SLUG.get(slug.toLowerCase());
}
