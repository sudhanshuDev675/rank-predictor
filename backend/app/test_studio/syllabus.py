"""Official syllabus taxonomy manager and context retriever for all supported exams."""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.test_studio.models import AuditLog, Chapter, StudioExamination, Subject, Topic


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", value.strip().lower()).strip("_")[:72] or "item"


# Baseline subject -> chapters -> topics across all 12 existing exams.
# Seeded cleanly with is_official=False until verified/approved by Admin against current-year bulletins.
BASELINE_SYLLABUS: dict[str, dict[str, list[tuple[str, str, list[str]]]]] = {
    "jee_main": {
        "physics": [
            ("Units & Measurements", "Class 11", ["SI Units & Dimensional Analysis", "Significant Figures & Error Propagation"]),
            ("Kinematics & Laws of Motion", "Class 11", ["Projectile & Relative Motion", "Newton's Laws, Friction & Circular Dynamics"]),
            ("Work, Energy, Power & Rotational Motion", "Class 11", ["Conservation of Energy & Collisions", "Moment of Inertia, Torque & Rolling Motion"]),
            ("Electrostatics & Current Electricity", "Class 12", ["Gauss Law, Electric Potential & Capacitors", "Kirchhoff's Laws, RC Circuits & Potentiometer"]),
            ("Magnetism & Electromagnetic Induction", "Class 12", ["Biot-Savart, Ampere Law & Moving Charges", "Faraday's Law, Lenz Law, Inductance & AC Circuits"]),
            ("Optics & Modern Physics", "Class 12", ["Ray Optics, Lenses & Wave Interference", "Photoelectric Effect, Bohr Atom, Nuclei & Semiconductors"]),
        ],
        "chemistry": [
            ("Atomic Structure & Chemical Bonding", "Class 11", ["Quantum Numbers & Electronic Configuration", "VSEPR, Hybridization & Molecular Orbital Theory"]),
            ("Thermodynamics & Chemical Equilibrium", "Class 11", ["Enthalpy, Entropy & Gibbs Free Energy", "Le Chatelier Principle, Ionic Equilibrium & pH"]),
            ("Electrochemistry & Chemical Kinetics", "Class 12", ["Nernst Equation & Conductance", "Order of Reaction, Rate Constant & Arrhenius Equation"]),
            ("Coordination Compounds & p/d-Block", "Class 12", ["Crystal Field Theory & Isomerism", "Oxidation States, Trends & Metallurgy"]),
            ("Organic Mechanisms & Hydrocarbons", "Class 11", ["GOC, Resonance, Hyperconjugation & Isomerism", "Alkanes, Alkenes, Alkynes & Aromatic Substitution"]),
            ("Carbonyls, Amines & Biomolecules", "Class 12", ["Aldehydes, Ketones, Carboxylic Acids & Named Reactions", "Amines, Diazonium Salts, Carbohydrates & Amino Acids"]),
        ],
        "mathematics": [
            ("Complex Numbers, Quadratics & Sequences", "Class 11", ["Argand Plane & De Moivre's Theorem", "Roots of Quadratics, AP, GP & Telescoping Series"]),
            ("Matrices, Determinants & Permutations", "Class 11/12", ["Linear Systems & Inverse of Matrix", "Combinatorics, Binomial Theorem & Probability"]),
            ("Coordinate Geometry", "Class 11", ["Straight Lines & Circles", "Parabola, Ellipse & Hyperbola Tangents"]),
            ("Differential Calculus & Applications", "Class 12", ["Limits, Continuity & Differentiability", "Maxima/Minima, Monotonicity & Mean Value Theorems"]),
            ("Integral Calculus & Differential Equations", "Class 12", ["Definite Integrals & King's Property", "Area Under Curves, Linear & Homogeneous ODEs"]),
            ("Vectors & 3D Geometry", "Class 12", ["Dot/Cross/Scalar Triple Product", "Shortest Distance Between Skew Lines & Planes"]),
        ],
    },
    "jee_adv": {
        "physics": [
            ("Mechanics & Rigid Body Dynamics", "Class 11", ["Angular Momentum Conservation & Instantaneous Axis", "Elasticity, Gravitation & Fluid Statics"]),
            ("Thermodynamics & Kinetic Theory", "Class 11", ["Carnot Cycle, Polytropic Processes & Calorimetry", "Conduction & Blackbody Radiation"]),
            ("Electrodynamics & Circuits", "Class 12", ["Dielectrics & Symmetric Resistor-Capacitor Networks", "Motional EMF & LR/LC/RLC Transients"]),
            ("Wave Optics & Modern Physics", "Class 12", ["YDSE with Slabs & Diffraction", "De Broglie Wavelength, X-Rays & Nuclear Decay"]),
        ],
        "chemistry": [
            ("Physical Chemistry Advanced", "Class 11/12", ["Real Gases, Electrochemistry & Phase Solutions", "Solid State Lattice & Surface Chemistry"]),
            ("Inorganic & Qualitative Analysis", "Class 11/12", ["Salt Analysis Anions/Cations", "Coordination Geometry & Magnetic Moments"]),
            ("Organic Stereochemistry & Synthesis", "Class 12", ["Optical & Conformational Isomerism", "Multi-Step Named Organic Synthesis"]),
        ],
        "mathematics": [
            ("Algebra & Probability", "Class 11/12", ["Bayes Theorem, Random Variables & Determinants", "Roots Localization & Complex Geometry"]),
            ("Calculus & Functional Equations", "Class 12", ["Reduction Formulae & Leibniz Rule", "Functional Relations & Differential Inequalities"]),
            ("3D Vectors & Conics", "Class 11/12", ["Coplanarity, Family of Planes & Normal Chord Properties"]),
        ],
    },
    "neet_ug": {
        "physics": [
            ("Mechanics, Gravitation & Properties of Matter", "Class 11", ["Motion in 1D/2D & Work-Energy", "Surface Tension, Viscosity & Gravitation"]),
            ("Heat, Waves & Oscillations", "Class 11", ["SHM, Standing Waves & Doppler Effect", "Thermodynamic Laws & KTG"]),
            ("Electricity, Magnetism & Optics", "Class 12", ["Current Circuits, Moving Coil Galvanometer & EM Waves", "Mirrors, Lenses, YDSE & Polarization"]),
            ("Modern Physics & Electronic Devices", "Class 12", ["Dual Nature, Binding Energy & Logic Gates"]),
        ],
        "chemistry": [
            ("Physical Chemistry (NCERT)", "Class 11/12", ["Mole Concept, Solutions & Colligative Properties", "Equilibrium, Electrochemistry & Kinetics"]),
            ("Inorganic Chemistry (NCERT)", "Class 11/12", ["Chemical Bonding, Periodic Trends & Coordination Chemistry"]),
            ("Organic Chemistry & Biomolecules", "Class 11/12", ["GOC, Alcohols, Carbonyls, Amines & Biomolecules"]),
        ],
        "botany": [
            ("Diversity & Plant Kingdom", "Class 11", ["Biological Classification, Algae, Bryophytes & Angiosperms"]),
            ("Cell Biology & Plant Physiology", "Class 11", ["Cell Cycle, Mitosis/Meiosis & Enzymes", "Photosynthesis (C3/C4), Respiration & Plant Hormones"]),
            ("Genetics, Biotechnology & Ecology", "Class 12", ["Molecular Basis of Inheritance & Lac Operon", "Ecosystems, Biodiversity & Recombinant DNA"]),
        ],
        "zoology": [
            ("Animal Kingdom & Structural Organisation", "Class 11", ["Phyla Classification & Epithelial/Connective Tissues"]),
            ("Human Physiology", "Class 11", ["Breathing, Cardiac Cycle, Nephron & Neural Conduction"]),
            ("Human Reproduction & Health", "Class 12", ["Gametogenesis, Menstrual Cycle, Immunity & AIDS/Cancer"]),
        ],
    },
    "gate_cs": {
        "general_aptitude": [
            ("Verbal & Analytical Aptitude", "UG", ["Reading Comprehension & Sentence Completion", "Data Interpretation & Spatial Reasoning"]),
        ],
        "engineering_discrete_math": [
            ("Discrete Mathematics", "UG", ["Propositional/Predicate Logic, Graph Theory & Combinatorics"]),
            ("Linear Algebra, Calculus & Probability", "UG", ["Eigenvalues, Rank, Conditional Probability & Bayes"]),
        ],
        "core_cs": [
            ("Algorithms & Data Structures", "UG", ["Asymptotic Complexity, Trees, Heaps, DP & Shortest Paths"]),
            ("Operating Systems, DBMS & Networks", "UG", ["CPU Scheduling, Deadlocks, Normalization, B+ Trees & TCP/IP"]),
            ("TOC, Compiler Design & Digital Logic", "UG", ["DFA/CFG/Undecidability, LR Parsing, Pipelining & Cache"]),
        ],
    },
    "gate_ece": {
        "general_aptitude": [("Verbal & Quantitative Aptitude", "UG", ["Logical Deductions & Numerical Aptitude"])],
        "engineering_mathematics": [("Math for ECE", "UG", ["Linear Algebra, Differential Equations, Complex Variables & Random Processes"])],
        "core_ece": [
            ("Network Theory & Signals/Systems", "UG", ["Laplace/Fourier/Z Transforms, Sampling & Two-Port Networks"]),
            ("Electronic Devices & Analog Circuits", "UG", ["MOSFET/BJT Amplifiers, Op-Amps & Semiconductor Carrier Transport"]),
            ("Digital Circuits, Control & Communications", "UG", ["FSMs, Bode/Nyquist Plots, PCM & Digital Modulation"]),
            ("Electromagnetics", "UG", ["Maxwell Equations, Waveguides & Transmission Lines"]),
        ],
    },
    "gate_ee": {
        "general_aptitude": [("Verbal & Quantitative Aptitude", "UG", ["Logical Deductions & Numerical Aptitude"])],
        "engineering_mathematics": [("Math for EE", "UG", ["Matrix Algebra, Vector Calculus, Laplace & Numerical Methods"])],
        "core_ee": [
            ("Electric Circuits & Electromagnetic Fields", "UG", ["Thevenin/Norton, Three-Phase AC & Transients"]),
            ("Electrical Machines & Power Systems", "UG", ["Transformers, Induction/Synchronous Machines & Load Flow/Faults"]),
            ("Power Electronics, Control & Measurements", "UG", ["Converters/Inverters, Root Locus & Bridges/Wattmeters"]),
        ],
    },
    "cat": {
        "varc": [
            ("Reading Comprehension", "Grad", ["Main Idea, Inference & Tone Across Humanities/Science Passages"]),
            ("Verbal Ability (TITA/MCQ)", "Grad", ["Para Jumbles, Odd Sentence Out & Para Summary"]),
        ],
        "dilr": [
            ("Data Interpretation Sets", "Grad", ["Tables, Charts, Caselets & Missing Data Grids"]),
            ("Logical Reasoning Sets", "Grad", ["Games/Tournaments, Scheduling, Routes & Venn Diagrams"]),
        ],
        "qa": [
            ("Arithmetic & Number Systems", "Grad", ["Percentages, Time-Speed-Distance, Mixtures & Remainders"]),
            ("Algebra, Geometry & Modern Math", "Grad", ["Functions, Inequalities, Circles/Triangles & P&C"]),
        ],
    },
    "clat_ug": {
        "english": [("Reading Comprehension & Grammar", "12th", ["Passage Inference, Idioms & Contextual Vocabulary"])],
        "current_affairs": [("Contemporary Events & Static GK", "12th", ["National Policies, International Summits & Awards"])],
        "legal_reasoning": [("Constitutional, Contract & Tort Principles", "12th", ["Fact-Principle Application & Landmark Statutory Concepts"])],
        "logical_reasoning": [("Critical Reasoning", "12th", ["Assumptions, Strengthening/Weakening Arguments & Paradoxes"])],
        "quantitative_techniques": [("Data Caselets", "12th", ["Ratios, Percentages & Mensuration from Short Passages"])],
    },
    "upsc_prelims": {
        "polity": [("Indian Polity & Constitution", "Grad", ["Fundamental Rights, Parliament, Federalism & Constitutional Bodies"])],
        "economy": [("Indian Economy & Current Developments", "Grad", ["Monetary Policy, Budget, External Sector & Social Schemes"])],
        "history": [("Ancient, Medieval, Modern History & Culture", "Grad", ["Indus/Vedic Culture, Bhakti/Sufi & National Freedom Movement"])],
        "geography": [("Indian/World Geography & Environment", "Grad", ["Monsoon, Drainage, Protected Areas, Climate Conventions & Biodiversity"])],
        "science_tech": [("Science, Space, Biotech & Defense", "Grad", ["Emerging Tech, Health Missions & Space Applications"])],
    },
    "cuet_ug": {
        "language": [("Reading Comprehension & Verbal Skills", "Class 12", ["Factual/Literary Passages, Vocabulary & Analogies"])],
        "domain_1": [("Core NCERT Domain Subject 1", "Class 12", ["NCERT Class 12 Conceptual & Case-Based Chapters"])],
        "domain_2": [("Core NCERT Domain Subject 2", "Class 12", ["NCERT Class 12 Conceptual & Application Chapters"])],
        "domain_3": [("General Test / Domain Subject 3", "Class 12", ["Quantitative Reasoning, GK & Logical Sequences"])],
    },
    "ugc_net": {
        "paper_1": [
            ("Teaching & Research Aptitude", "PG", ["Teaching Methods, Research Ethics, Sampling & ICT"]),
            ("Comprehension, DI, Logical & Higher Education", "PG", ["Indian Logic (Pramanas), People & Environment, DI"]),
        ],
        "paper_2": [("Core Postgraduate Specialization", "PG", ["Foundational Theories, Methodology & Applied Units"])],
    },
    "ssc_cgl": {
        "reasoning": [("General Intelligence & Reasoning", "Grad", ["Analogies, Coding-Decoding, Syllogisms & Non-Verbal Series"])],
        "general_awareness": [("Static GK & Current Affairs", "Grad", ["Polity, History, Geography, General Science & Economy"])],
        "quant": [("Quantitative Aptitude", "Grad", ["Trigonometry, Geometry, Mensuration, Profit-Loss & DI"])],
        "english": [("English Comprehension & Grammar", "Grad", ["Error Spotting, Cloze Test, Idioms & Active/Passive"])],
    },
}


def seed_baseline_syllabus_for_exam(
    session: Session,
    exam: StudioExamination,
    *,
    commit: bool = True,
) -> int:
    """Populate baseline Subject -> Chapter -> Topic hierarchy for an exam if chapters are missing."""
    spec = BASELINE_SYLLABUS.get(exam.code)
    subjects = session.scalars(
        select(Subject).where(Subject.examination_id == exam.id).order_by(Subject.display_order.asc())
    ).all()
    if not subjects:
        return 0

    added = 0
    for subj in subjects:
        existing_ch_cnt = session.scalar(select(func.count(Chapter.id)).where(Chapter.subject_id == subj.id)) or 0
        if existing_ch_cnt > 0:
            continue

        # Match subject key flexibly against BASELINE_SYLLABUS
        chapters_def = None
        if spec:
            if subj.code in spec:
                chapters_def = spec[subj.code]
            else:
                for k, v in spec.items():
                    if k in subj.code or subj.code in k:
                        chapters_def = v
                        break

        if not chapters_def:
            chapters_def = [
                (f"{subj.name} — Core Foundations", None, [f"{subj.name} Key Concepts & Problem Solving"]),
            ]

        for idx, (ch_name, cls_level, topic_names) in enumerate(chapters_def):
            ch = Chapter(
                subject_id=subj.id,
                code=_slug(f"{subj.code}_{ch_name}"),
                name=ch_name,
                syllabus_weight=round(1.0 / max(len(chapters_def), 1), 3),
                class_level=cls_level,
                is_official=False,
                display_order=idx,
            )
            session.add(ch)
            session.flush()
            added += 1

            for t_name in topic_names:
                session.add(
                    Topic(
                        chapter_id=ch.id,
                        code=_slug(t_name),
                        name=t_name,
                    )
                )

    session.flush()
    if commit:
        session.commit()
    return added


def ensure_all_syllabuses_seeded(session: Session, *, commit: bool = True) -> None:
    exams = session.scalars(select(StudioExamination)).all()
    if not exams:
        return
    # Pre-check subjects and chapter counts in bulk (2 queries total) to skip already-seeded exams cleanly.
    all_subjects = session.scalars(select(Subject)).all()
    chapter_counts = dict(
        session.execute(
            select(Chapter.subject_id, func.count(Chapter.id)).group_by(Chapter.subject_id)
        ).all()
    )
    subjects_by_exam: dict[int, list[Subject]] = {}
    for subj in all_subjects:
        subjects_by_exam.setdefault(subj.examination_id, []).append(subj)

    needs_seed = False
    for ex in exams:
        subjs = subjects_by_exam.get(ex.id, [])
        if any(chapter_counts.get(s.id, 0) == 0 for s in subjs):
            seed_baseline_syllabus_for_exam(session, ex, commit=False)
            needs_seed = True

    if needs_seed:
        session.flush()
        if commit:
            session.commit()


def get_syllabus_tree(session: Session, exam_code: str) -> dict[str, Any]:
    # Select only public fields. Outer joins preserve empty subjects, chapters
    # and exams, while one ordered result replaces four database round trips.
    query = (
        select(
            StudioExamination.id.label("exam_id"), StudioExamination.name.label("exam_name"),
            Subject.id.label("subject_id"), Subject.code.label("subject_code"),
            Subject.name.label("subject_name"), Subject.blueprint_subject_id,
            Chapter.id.label("chapter_id"), Chapter.code.label("chapter_code"),
            Chapter.name.label("chapter_name"), Chapter.syllabus_weight, Chapter.class_level, Chapter.is_official,
            Topic.id.label("topic_id"), Topic.code.label("topic_code"), Topic.name.label("topic_name"),
            Topic.learning_objectives,
        )
        .select_from(StudioExamination)
        .outerjoin(StudioExamination.subjects)
        .outerjoin(Subject.chapters)
        .outerjoin(Chapter.topics)
        .where(StudioExamination.code == exam_code)
        .order_by(Subject.display_order, Subject.id, Chapter.display_order, Chapter.id, Topic.id)
    )
    for initial_read in (True, False):
        subjects: list[dict[str, Any]] = []
        exam_id = None
        for row in session.execute(query):
            exam_id, exam_name = row.exam_id, row.exam_name
            if row.subject_id is None:
                continue
            if not subjects or subjects[-1]["id"] != row.subject_id:
                subjects.append({
                    "id": row.subject_id, "code": row.subject_code, "name": row.subject_name,
                    "blueprint_subject_id": row.blueprint_subject_id, "chapters": [],
                })
            if row.chapter_id is None:
                continue
            chapters = subjects[-1]["chapters"]
            if not chapters or chapters[-1]["id"] != row.chapter_id:
                chapters.append({
                    "id": row.chapter_id, "code": row.chapter_code, "name": row.chapter_name,
                    "syllabus_weight": row.syllabus_weight, "class_level": row.class_level,
                    "is_official": row.is_official, "topics": [],
                })
            if row.topic_id is not None:
                chapters[-1]["topics"].append({
                    "id": row.topic_id, "code": row.topic_code, "name": row.topic_name,
                    "learning_objectives": row.learning_objectives,
                })
        if exam_id is None:
            raise ValueError(f"Unknown examination '{exam_code}'.")
        if initial_read and any(not subject["chapters"] for subject in subjects):
            seed_baseline_syllabus_for_exam(session, session.get(StudioExamination, exam_id))
            continue
        break
    return {"examination_code": exam_code, "examination_name": exam_name, "subjects": subjects}


def upsert_chapter(
    session: Session,
    *,
    examination_code: str,
    subject_code: str,
    chapter_name: str,
    syllabus_weight: float = 1.0,
    class_level: str | None = None,
    is_official: bool = False,
    actor: str = "admin",
) -> dict[str, Any]:
    exam = session.scalar(select(StudioExamination).where(StudioExamination.code == examination_code))
    if exam is None:
        raise ValueError(f"Unknown examination '{examination_code}'.")
    subj = session.scalar(
        select(Subject).where(Subject.examination_id == exam.id, Subject.code == subject_code)
    )
    if subj is None:
        raise ValueError(f"Unknown subject '{subject_code}' for '{examination_code}'.")

    ch_code = _slug(f"{subj.code}_{chapter_name}")
    ch = session.scalar(select(Chapter).where(Chapter.subject_id == subj.id, Chapter.code == ch_code))
    if ch is None:
        max_ord = session.scalar(select(func.max(Chapter.display_order)).where(Chapter.subject_id == subj.id))
        ch = Chapter(
            subject_id=subj.id,
            code=ch_code,
            name=chapter_name.strip(),
            syllabus_weight=syllabus_weight,
            class_level=class_level,
            is_official=is_official,
            display_order=(int(max_ord) + 1) if max_ord is not None else 0,
        )
        session.add(ch)
    else:
        ch.name = chapter_name.strip()
        ch.syllabus_weight = syllabus_weight
        ch.class_level = class_level
        ch.is_official = is_official

    session.flush()
    session.add(
        AuditLog(
            actor_role=actor,
            action="upsert_syllabus_chapter",
            resource_type="chapter",
            resource_id=str(ch.id),
            metadata_json=f'{{"exam":"{examination_code}","subject":"{subject_code}","official":{str(is_official).lower()}}}',
        )
    )
    session.commit()
    return {
        "id": ch.id,
        "code": ch.code,
        "name": ch.name,
        "subject_code": subj.code,
        "is_official": ch.is_official,
    }


def upsert_topic(
    session: Session,
    *,
    chapter_id: int,
    topic_name: str,
    learning_objectives: str | None = None,
    actor: str = "admin",
) -> dict[str, Any]:
    ch = session.get(Chapter, chapter_id)
    if ch is None:
        raise ValueError(f"Chapter #{chapter_id} not found.")
    t_code = _slug(topic_name)
    topic = session.scalar(select(Topic).where(Topic.chapter_id == ch.id, Topic.code == t_code))
    if topic is None:
        topic = Topic(
            chapter_id=ch.id,
            code=t_code,
            name=topic_name.strip(),
            learning_objectives=learning_objectives,
        )
        session.add(topic)
    else:
        topic.name = topic_name.strip()
        if learning_objectives is not None:
            topic.learning_objectives = learning_objectives
    session.flush()
    session.add(
        AuditLog(
            actor_role=actor,
            action="upsert_syllabus_topic",
            resource_type="topic",
            resource_id=str(topic.id),
            metadata_json=f'{{"chapter_id":{ch.id}}}',
        )
    )
    session.commit()
    return {
        "id": topic.id,
        "code": topic.code,
        "name": topic.name,
        "chapter_id": ch.id,
    }


def retrieve_syllabus_context(
    session: Session,
    *,
    examination_code: str,
    subject_code: str,
    chapter_code: str | None = None,
    topic_code: str | None = None,
) -> dict[str, Any]:
    """Retrieve structured syllabus context to ground AI batch generation prompts."""
    tree = get_syllabus_tree(session, examination_code)
    subj_obj = next((s for s in tree["subjects"] if s["code"] == subject_code), None)
    if subj_obj is None:
        raise ValueError(f"Subject '{subject_code}' not found for '{examination_code}'.")

    chapters = subj_obj["chapters"]
    if chapter_code:
        matched = [c for c in chapters if c["code"] == chapter_code]
        if not matched:
            raise ValueError(f"Chapter '{chapter_code}' not found under '{subject_code}'.")
        chapters = matched

    selected_ch = chapters[0]
    topics = selected_ch["topics"]
    if topic_code:
        t_matched = [t for t in topics if t["code"] == topic_code]
        if t_matched:
            topics = t_matched

    return {
        "examination_code": examination_code,
        "examination_name": tree["examination_name"],
        "subject_id": subj_obj["id"],
        "subject_code": subj_obj["code"],
        "subject_name": subj_obj["name"],
        "chapter_id": selected_ch["id"],
        "chapter_code": selected_ch["code"],
        "chapter_name": selected_ch["name"],
        "topic_id": topics[0]["id"] if topics else None,
        "topic_name": topics[0]["name"] if topics else selected_ch["name"],
        "syllabus_topics": [t["name"] for t in topics],
        "is_official_syllabus": bool(selected_ch["is_official"]),
    }
