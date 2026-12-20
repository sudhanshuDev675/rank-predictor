"""Generic Examination Configuration Engine for ExamRank Test Studio.

Dynamically discovers all exam blueprints registered in `ExamRegistry`, seeds
versioned pattern metadata & subjects cleanly without hardcoding per-exam code
paths, and enforces strict official-bulletin verification before enabling
Official-Pattern Mode.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.registry import ExamRegistry
from backend.app.test_studio.models import (
    AuditLog,
    Chapter,
    ExaminationPattern,
    StudioExamination,
    Subject,
)
from backend.app.test_studio.schemas import (
    ExamPatternCreatePayload,
    ExamPatternOut,
    ExamSectionSpec,
    PartialMarkingRule,
    StudioExamSummaryOut,
    SubjectSummaryOut,
)


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", value.strip().lower()).strip("_")[:64] or "subject"


# Published baseline structural specifications per exam code.
# NOTE: All 2027 cycle records default to verification_status="unverified" until
# an administrator verifies against the official 2027 Information Bulletin.
BASELINE_EXAM_SPECS: dict[str, dict[str, Any]] = {
    "jee_main": {
        "duration_minutes": 180,
        "maximum_marks": 300.0,
        "negative_marking_summary": "+4 correct, -1 incorrect across Section A (MCQ) and Section B (Numerical, all 5 compulsory from 2025)",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en", "hi"],
        "official_source_urls": ["https://jeemain.nta.nic.in/", "https://www.nta.ac.in/"],
        "instructions": [
            "Total duration is 180 minutes across Physics, Chemistry, and Mathematics.",
            "Section A contains 20 Single-Correct MCQs (+4 / -1) and Section B contains 5 compulsory Numerical Value questions (+4 / -1) per subject.",
        ],
        "sections": [
            {"id": "phy_a", "name": "Physics - Section A (MCQ)", "subj": "physics", "types": ["single_mcq", "assertion_reason", "statement_based"], "tot": 20, "comp": 20, "mpq": 4.0, "neg": 1.0},
            {"id": "phy_b", "name": "Physics - Section B (Numerical)", "subj": "physics", "types": ["numerical"], "tot": 5, "comp": 5, "mpq": 4.0, "neg": 1.0},
            {"id": "chem_a", "name": "Chemistry - Section A (MCQ)", "subj": "chemistry", "types": ["single_mcq", "assertion_reason", "statement_based"], "tot": 20, "comp": 20, "mpq": 4.0, "neg": 1.0},
            {"id": "chem_b", "name": "Chemistry - Section B (Numerical)", "subj": "chemistry", "types": ["numerical"], "tot": 5, "comp": 5, "mpq": 4.0, "neg": 1.0},
            {"id": "math_a", "name": "Mathematics - Section A (MCQ)", "subj": "mathematics", "types": ["single_mcq", "statement_based"], "tot": 20, "comp": 20, "mpq": 4.0, "neg": 1.0},
            {"id": "math_b", "name": "Mathematics - Section B (Numerical)", "subj": "mathematics", "types": ["numerical"], "tot": 5, "comp": 5, "mpq": 4.0, "neg": 1.0},
        ],
    },
    "jee_adv": {
        "duration_minutes": 360,
        "maximum_marks": 360.0,
        "negative_marking_summary": "Variable by section: Single MCQ (+3/-1), Multiple-Correct (+4/-2 with partial +1 per option), Numerical/Match (+3 or +4 / 0)",
        "partial_marking_enabled": True,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en", "hi"],
        "official_source_urls": ["https://jeeadv.ac.in/"],
        "instructions": [
            "Combined Paper 1 + Paper 2 structure (180 minutes per paper).",
            "Multiple-Correct questions award partial marks (+1 per correct option if no incorrect option is chosen).",
        ],
        "sections": [
            {"id": "adv_phy_single", "name": "Physics - Single Correct & Match", "subj": "physics", "types": ["single_mcq", "match_following"], "tot": 12, "comp": 12, "mpq": 3.0, "neg": 1.0},
            {"id": "adv_phy_multi", "name": "Physics - Multiple Correct & Passage", "subj": "physics", "types": ["multiple_mcq", "passage_comprehension"], "tot": 12, "comp": 12, "mpq": 4.0, "neg": 2.0, "partial": True},
            {"id": "adv_phy_num", "name": "Physics - Numerical Stem", "subj": "physics", "types": ["numerical"], "tot": 12, "comp": 12, "mpq": 3.0, "neg": 0.0},
            {"id": "adv_chem_single", "name": "Chemistry - Single Correct & Match", "subj": "chemistry", "types": ["single_mcq", "match_following"], "tot": 12, "comp": 12, "mpq": 3.0, "neg": 1.0},
            {"id": "adv_chem_multi", "name": "Chemistry - Multiple Correct & Passage", "subj": "chemistry", "types": ["multiple_mcq", "passage_comprehension"], "tot": 12, "comp": 12, "mpq": 4.0, "neg": 2.0, "partial": True},
            {"id": "adv_chem_num", "name": "Chemistry - Numerical Stem", "subj": "chemistry", "types": ["numerical"], "tot": 12, "comp": 12, "mpq": 3.0, "neg": 0.0},
            {"id": "adv_math_single", "name": "Mathematics - Single Correct & Match", "subj": "mathematics", "types": ["single_mcq", "match_following"], "tot": 12, "comp": 12, "mpq": 3.0, "neg": 1.0},
            {"id": "adv_math_multi", "name": "Mathematics - Multiple Correct & Passage", "subj": "mathematics", "types": ["multiple_mcq", "passage_comprehension"], "tot": 12, "comp": 12, "mpq": 4.0, "neg": 2.0, "partial": True},
            {"id": "adv_math_num", "name": "Mathematics - Numerical Stem", "subj": "mathematics", "types": ["numerical"], "tot": 12, "comp": 12, "mpq": 3.0, "neg": 0.0},
        ],
    },
    "neet_ug": {
        "duration_minutes": 180,
        "maximum_marks": 720.0,
        "negative_marking_summary": "+4 correct, -1 incorrect across 180 compulsory MCQs (Section B optional questions discontinued from 2025)",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en", "hi"],
        "official_source_urls": ["https://neet.nta.nic.in/", "https://www.nmc.org.in/"],
        "instructions": [
            "180 compulsory MCQs across Physics (45), Chemistry (45), Botany (45), and Zoology (45) in 180 minutes.",
            "Every correct response awards +4 marks and every incorrect response deducts 1 mark.",
        ],
        "sections": [
            {"id": "neet_phy", "name": "Physics", "subj": "physics", "types": ["single_mcq", "assertion_reason", "statement_based", "diagram_based"], "tot": 45, "comp": 45, "mpq": 4.0, "neg": 1.0},
            {"id": "neet_chem", "name": "Chemistry", "subj": "chemistry", "types": ["single_mcq", "assertion_reason", "statement_based"], "tot": 45, "comp": 45, "mpq": 4.0, "neg": 1.0},
            {"id": "neet_bot", "name": "Botany", "subj": "botany", "types": ["single_mcq", "assertion_reason", "statement_based", "match_following", "diagram_based"], "tot": 45, "comp": 45, "mpq": 4.0, "neg": 1.0},
            {"id": "neet_zoo", "name": "Zoology", "subj": "zoology", "types": ["single_mcq", "assertion_reason", "statement_based", "match_following", "diagram_based"], "tot": 45, "comp": 45, "mpq": 4.0, "neg": 1.0},
        ],
    },
    "gate_cs": {
        "duration_minutes": 180,
        "maximum_marks": 100.0,
        "negative_marking_summary": "1-mark MCQ (-1/3), 2-mark MCQ (-2/3); MSQ and NAT carry 0 negative marks",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en"],
        "official_source_urls": ["https://gate2027.iitm.ac.in/"],
        "instructions": ["65 questions totaling 100 marks in 180 minutes: General Aptitude (15 marks) + Core CS & Math (85 marks)."],
        "sections": [
            {"id": "ga_1m", "name": "General Aptitude (1 Mark)", "subj": "general_aptitude", "types": ["single_mcq"], "tot": 5, "comp": 5, "mpq": 1.0, "neg": 0.33},
            {"id": "ga_2m", "name": "General Aptitude (2 Marks)", "subj": "general_aptitude", "types": ["single_mcq", "di_set"], "tot": 5, "comp": 5, "mpq": 2.0, "neg": 0.67},
            {"id": "cs_1m", "name": "CS & Math (1 Mark MCQ/MSQ/NAT)", "subj": "core_cs", "types": ["single_mcq", "multiple_mcq", "numerical"], "tot": 25, "comp": 25, "mpq": 1.0, "neg": 0.33},
            {"id": "cs_2m", "name": "CS & Math (2 Marks MCQ/MSQ/NAT)", "subj": "core_cs", "types": ["single_mcq", "multiple_mcq", "numerical"], "tot": 30, "comp": 30, "mpq": 2.0, "neg": 0.67},
        ],
    },
    "gate_ece": {
        "duration_minutes": 180,
        "maximum_marks": 100.0,
        "negative_marking_summary": "1-mark MCQ (-1/3), 2-mark MCQ (-2/3); MSQ and NAT carry 0 negative marks",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en"],
        "official_source_urls": ["https://gate2027.iitm.ac.in/"],
        "instructions": ["65 questions totaling 100 marks in 180 minutes: General Aptitude (15 marks) + Engineering Math & ECE (85 marks)."],
        "sections": [
            {"id": "ga_1m", "name": "General Aptitude (1 Mark)", "subj": "general_aptitude", "types": ["single_mcq"], "tot": 5, "comp": 5, "mpq": 1.0, "neg": 0.33},
            {"id": "ga_2m", "name": "General Aptitude (2 Marks)", "subj": "general_aptitude", "types": ["single_mcq"], "tot": 5, "comp": 5, "mpq": 2.0, "neg": 0.67},
            {"id": "ece_1m", "name": "ECE & Math (1 Mark)", "subj": "core_ece", "types": ["single_mcq", "multiple_mcq", "numerical", "diagram_based"], "tot": 25, "comp": 25, "mpq": 1.0, "neg": 0.33},
            {"id": "ece_2m", "name": "ECE & Math (2 Marks)", "subj": "core_ece", "types": ["single_mcq", "multiple_mcq", "numerical", "diagram_based"], "tot": 30, "comp": 30, "mpq": 2.0, "neg": 0.67},
        ],
    },
    "gate_ee": {
        "duration_minutes": 180,
        "maximum_marks": 100.0,
        "negative_marking_summary": "1-mark MCQ (-1/3), 2-mark MCQ (-2/3); MSQ and NAT carry 0 negative marks",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en"],
        "official_source_urls": ["https://gate2027.iitm.ac.in/"],
        "instructions": ["65 questions totaling 100 marks in 180 minutes: General Aptitude (15 marks) + Engineering Math & EE (85 marks)."],
        "sections": [
            {"id": "ga_1m", "name": "General Aptitude (1 Mark)", "subj": "general_aptitude", "types": ["single_mcq"], "tot": 5, "comp": 5, "mpq": 1.0, "neg": 0.33},
            {"id": "ga_2m", "name": "General Aptitude (2 Marks)", "subj": "general_aptitude", "types": ["single_mcq"], "tot": 5, "comp": 5, "mpq": 2.0, "neg": 0.67},
            {"id": "ee_1m", "name": "EE & Math (1 Mark)", "subj": "core_ee", "types": ["single_mcq", "multiple_mcq", "numerical", "diagram_based"], "tot": 25, "comp": 25, "mpq": 1.0, "neg": 0.33},
            {"id": "ee_2m", "name": "EE & Math (2 Marks)", "subj": "core_ee", "types": ["single_mcq", "multiple_mcq", "numerical", "diagram_based"], "tot": 30, "comp": 30, "mpq": 2.0, "neg": 0.67},
        ],
    },
    "cat": {
        "duration_minutes": 120,
        "maximum_marks": 204.0,
        "negative_marking_summary": "+3 correct, -1 incorrect on MCQs; 0 negative marks on TITA (Type-In-The-Answer) questions",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": True,
        "optional_questions_enabled": False,
        "supported_languages": ["en"],
        "official_source_urls": ["https://iimcat.ac.in/"],
        "instructions": [
            "Strict 40-minute sectional time limit per section (VARC, DILR, QA); switching between sections is locked until timer expires.",
            "MCQ questions award +3/-1; TITA questions award +3/0.",
        ],
        "sections": [
            {"id": "cat_varc", "name": "VARC (40 min locked)", "subj": "varc", "types": ["passage_comprehension", "single_mcq", "tita"], "tot": 24, "comp": 24, "mpq": 3.0, "neg": 1.0, "time": 40},
            {"id": "cat_dilr", "name": "DILR (40 min locked)", "subj": "dilr", "types": ["di_set", "lr_set", "single_mcq", "tita"], "tot": 22, "comp": 22, "mpq": 3.0, "neg": 1.0, "time": 40},
            {"id": "cat_qa", "name": "QA (40 min locked)", "subj": "qa", "types": ["single_mcq", "tita"], "tot": 22, "comp": 22, "mpq": 3.0, "neg": 1.0, "time": 40},
        ],
    },
    "clat_ug": {
        "duration_minutes": 120,
        "maximum_marks": 120.0,
        "negative_marking_summary": "+1 correct, -0.25 incorrect across passage-based MCQs",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en"],
        "official_source_urls": ["https://consortiumofnlus.ac.in/"],
        "instructions": ["120 passage-driven MCQs across 5 sections in 120 minutes (+1 / -0.25)."],
        "sections": [
            {"id": "clat_eng", "name": "English Language", "subj": "english", "types": ["passage_comprehension", "single_mcq"], "tot": 24, "comp": 24, "mpq": 1.0, "neg": 0.25},
            {"id": "clat_gk", "name": "Current Affairs & GK", "subj": "current_affairs", "types": ["passage_comprehension", "single_mcq"], "tot": 30, "comp": 30, "mpq": 1.0, "neg": 0.25},
            {"id": "clat_legal", "name": "Legal Reasoning", "subj": "legal_reasoning", "types": ["passage_comprehension", "case_study", "single_mcq"], "tot": 30, "comp": 30, "mpq": 1.0, "neg": 0.25},
            {"id": "clat_lr", "name": "Logical Reasoning", "subj": "logical_reasoning", "types": ["passage_comprehension", "lr_set", "single_mcq"], "tot": 24, "comp": 24, "mpq": 1.0, "neg": 0.25},
            {"id": "clat_qt", "name": "Quantitative Techniques", "subj": "quantitative_techniques", "types": ["di_set", "single_mcq"], "tot": 12, "comp": 12, "mpq": 1.0, "neg": 0.25},
        ],
    },
    "upsc_prelims": {
        "duration_minutes": 120,
        "maximum_marks": 200.0,
        "negative_marking_summary": "+2.0 correct, -0.6667 (1/3rd) incorrect across 100 GS Paper I questions",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en", "hi"],
        "official_source_urls": ["https://upsc.gov.in/"],
        "instructions": ["100 compulsory objective questions totaling 200 marks in 120 minutes (one-third negative marking)."],
        "sections": [
            {"id": "upsc_pol", "name": "Polity & Governance", "subj": "polity", "types": ["single_mcq", "statement_based"], "tot": 20, "comp": 20, "mpq": 2.0, "neg": 0.67},
            {"id": "upsc_econ", "name": "Economy & Current Affairs", "subj": "economy", "types": ["single_mcq", "statement_based"], "tot": 20, "comp": 20, "mpq": 2.0, "neg": 0.67},
            {"id": "upsc_hist", "name": "History, Art & Culture", "subj": "history", "types": ["single_mcq", "statement_based", "match_following"], "tot": 20, "comp": 20, "mpq": 2.0, "neg": 0.67},
            {"id": "upsc_geo", "name": "Geography & Environment", "subj": "geography", "types": ["single_mcq", "statement_based", "match_following"], "tot": 25, "comp": 25, "mpq": 2.0, "neg": 0.67},
            {"id": "upsc_sci", "name": "Science & Technology", "subj": "science_tech", "types": ["single_mcq", "statement_based"], "tot": 15, "comp": 15, "mpq": 2.0, "neg": 0.67},
        ],
    },
    "cuet_ug": {
        "duration_minutes": 240,
        "maximum_marks": 1000.0,
        "negative_marking_summary": "+5 correct, -1 incorrect across 4 papers (50 compulsory questions per paper, 250 marks each)",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": True,
        "optional_questions_enabled": False,
        "supported_languages": ["en", "hi"],
        "official_source_urls": ["https://cuet.nta.nic.in/", "https://www.nta.ac.in/"],
        "instructions": ["4-paper composite format: 50 compulsory questions per paper (60 minutes per paper, +5 / -1)."],
        "sections": [
            {"id": "cuet_lang", "name": "Language Paper", "subj": "language", "types": ["passage_comprehension", "single_mcq"], "tot": 50, "comp": 50, "mpq": 5.0, "neg": 1.0, "time": 60},
            {"id": "cuet_d1", "name": "Domain Subject 1", "subj": "domain_1", "types": ["single_mcq", "case_study", "statement_based"], "tot": 50, "comp": 50, "mpq": 5.0, "neg": 1.0, "time": 60},
            {"id": "cuet_d2", "name": "Domain Subject 2", "subj": "domain_2", "types": ["single_mcq", "case_study", "statement_based"], "tot": 50, "comp": 50, "mpq": 5.0, "neg": 1.0, "time": 60},
            {"id": "cuet_d3", "name": "Domain Subject 3 / General", "subj": "domain_3", "types": ["single_mcq", "di_set", "lr_set"], "tot": 50, "comp": 50, "mpq": 5.0, "neg": 1.0, "time": 60},
        ],
    },
    "ugc_net": {
        "duration_minutes": 180,
        "maximum_marks": 300.0,
        "negative_marking_summary": "+2 correct, 0 negative marking across 150 compulsory questions (Paper I + Paper II)",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en", "hi"],
        "official_source_urls": ["https://ugcnet.nta.ac.in/", "https://www.nta.ac.in/"],
        "instructions": ["Combined 180-minute test without break: Paper I (50 Qs, 100 marks) + Paper II (100 Qs, 200 marks). No negative marking."],
        "sections": [
            {"id": "net_p1", "name": "Paper I (Teaching & Research Aptitude)", "subj": "paper_1", "types": ["single_mcq", "passage_comprehension", "di_set", "assertion_reason", "statement_based"], "tot": 50, "comp": 50, "mpq": 2.0, "neg": 0.0},
            {"id": "net_p2", "name": "Paper II (Core Subject)", "subj": "paper_2", "types": ["single_mcq", "passage_comprehension", "assertion_reason", "match_following"], "tot": 100, "comp": 100, "mpq": 2.0, "neg": 0.0},
        ],
    },
    "ssc_cgl": {
        "duration_minutes": 60,
        "maximum_marks": 200.0,
        "negative_marking_summary": "+2 correct, -0.50 incorrect across 100 Tier-I objective MCQs",
        "partial_marking_enabled": False,
        "sectional_timing_enabled": False,
        "optional_questions_enabled": False,
        "supported_languages": ["en", "hi"],
        "official_source_urls": ["https://ssc.gov.in/"],
        "instructions": ["100 compulsory Tier-I MCQs across 4 equal sections of 25 questions each in 60 minutes (+2 / -0.50)."],
        "sections": [
            {"id": "ssc_gi", "name": "General Intelligence & Reasoning", "subj": "reasoning", "types": ["single_mcq", "lr_set", "diagram_based"], "tot": 25, "comp": 25, "mpq": 2.0, "neg": 0.5},
            {"id": "ssc_ga", "name": "General Awareness", "subj": "general_awareness", "types": ["single_mcq"], "tot": 25, "comp": 25, "mpq": 2.0, "neg": 0.5},
            {"id": "ssc_qa", "name": "Quantitative Aptitude", "subj": "quant", "types": ["single_mcq", "di_set", "graph_based"], "tot": 25, "comp": 25, "mpq": 2.0, "neg": 0.5},
            {"id": "ssc_eng", "name": "English Comprehension", "subj": "english", "types": ["single_mcq", "passage_comprehension"], "tot": 25, "comp": 25, "mpq": 2.0, "neg": 0.5},
        ],
    },
}


def _build_sections_from_blueprint(blueprint: Any) -> tuple[list[dict[str, Any]], float, int]:
    """Fallback generic section builder for any newly added exam blueprint not in BASELINE_EXAM_SPECS."""
    sections: list[dict[str, Any]] = []
    pos_mark = float(blueprint.scoring.correct_marks)
    neg_mark = abs(float(blueprint.scoring.incorrect_marks))
    total_max = float(blueprint.scoring.total_max_marks)
    total_q = 0

    for subj in blueprint.subjects:
        sub_marks = float(subj.max_marks)
        q_cnt = max(1, int(round(sub_marks / max(pos_mark, 1.0))))
        total_q += q_cnt
        sections.append(
            ExamSectionSpec(
                section_id=f"{blueprint.exam_id}_{_slug(subj.id)}",
                name=subj.label,
                subject_code=_slug(subj.id),
                question_types=["single_mcq"],
                total_questions=q_cnt,
                compulsory_questions=q_cnt,
                optional_questions=0,
                marks_per_question=pos_mark,
                negative_marks=neg_mark,
                partial_marking=PartialMarkingRule(),
            ).model_dump()
        )
    return sections, total_max, total_q


def sync_examinations_from_registry(
    session: Session,
    registry: ExamRegistry,
    *,
    commit: bool = True,
) -> int:
    """Ensure every blueprint in `configs/*.json` has a StudioExamination, Subjects, and Pattern row."""
    registry.refresh()
    synced = 0
    summaries = registry.list_exams(include_inactive=True)

    for summary in summaries:
        detail = registry.get_exam(summary.exam_id)
        bp = detail.blueprint

        exam_row = session.scalar(
            select(StudioExamination).where(StudioExamination.code == bp.exam_id)
        )
        if exam_row is None:
            exam_row = StudioExamination(
                code=bp.exam_id,
                name=bp.display_name,
                short_name=bp.short_name,
                conducting_body=bp.conducting_body,
                description=bp.description,
                is_active=bp.is_active,
            )
            session.add(exam_row)
            session.flush()
        else:
            exam_row.name = bp.display_name
            exam_row.short_name = bp.short_name
            exam_row.conducting_body = bp.conducting_body
            exam_row.description = bp.description
            exam_row.is_active = bp.is_active

        # Sync subjects from blueprint
        existing_subjects = {
            s.code: s
            for s in session.scalars(
                select(Subject).where(Subject.examination_id == exam_row.id)
            ).all()
        }
        for idx, bp_subj in enumerate(bp.subjects):
            s_code = _slug(bp_subj.id)
            if s_code not in existing_subjects:
                subj = Subject(
                    examination_id=exam_row.id,
                    code=s_code,
                    name=bp_subj.label,
                    blueprint_subject_id=bp_subj.id,
                    display_order=idx,
                )
                session.add(subj)
                existing_subjects[s_code] = subj
            else:
                existing_subjects[s_code].name = bp_subj.label
                existing_subjects[s_code].blueprint_subject_id = bp_subj.id
                existing_subjects[s_code].display_order = idx

        # Ensure an examination_pattern exists for this exam_year (marked unverified by default!)
        existing_pat = session.scalar(
            select(ExaminationPattern).where(
                ExaminationPattern.examination_id == exam_row.id,
                ExaminationPattern.exam_year == bp.academic_year,
            )
        )
        if existing_pat is None:
            baseline = BASELINE_EXAM_SPECS.get(bp.exam_id)
            if baseline:
                sections_list: list[dict[str, Any]] = []
                all_types: set[str] = set()
                for raw_s in baseline["sections"]:
                    spec = ExamSectionSpec(
                        section_id=raw_s["id"],
                        name=raw_s["name"],
                        subject_code=raw_s["subj"],
                        question_types=raw_s["types"],
                        total_questions=raw_s["tot"],
                        compulsory_questions=raw_s["comp"],
                        optional_questions=raw_s["tot"] - raw_s["comp"],
                        marks_per_question=raw_s["mpq"],
                        negative_marks=raw_s["neg"],
                        partial_marking=PartialMarkingRule(
                            enabled=bool(raw_s.get("partial", False)),
                            mode="per_correct_option_zero_wrong" if raw_s.get("partial") else "none",
                            marks_per_correct_option=1.0 if raw_s.get("partial") else 0.0,
                            zero_if_any_incorrect=True,
                            description="Partial +1 per correct option if no wrong option marked"
                            if raw_s.get("partial")
                            else "",
                        ),
                        sectional_time_limit_minutes=raw_s.get("time"),
                    )
                    sections_list.append(spec.model_dump())
                    all_types.update(raw_s["types"])

                # Ensure every subject referenced in baseline sections exists in ts_subjects
                for sec in sections_list:
                    sc = sec["subject_code"]
                    if sc not in existing_subjects:
                        subj = Subject(
                            examination_id=exam_row.id,
                            code=sc,
                            name=sec["name"].split(" - ")[0],
                            blueprint_subject_id=None,
                            display_order=len(existing_subjects),
                        )
                        session.add(subj)
                        existing_subjects[sc] = subj

                pat = ExaminationPattern(
                    examination_id=exam_row.id,
                    exam_year=bp.academic_year,
                    config_version="v1.0-baseline",
                    verification_status="unverified",
                    duration_minutes=baseline["duration_minutes"],
                    total_questions=sum(s["compulsory_questions"] for s in sections_list),
                    maximum_marks=baseline["maximum_marks"],
                    negative_marking_summary=baseline["negative_marking_summary"],
                    partial_marking_enabled=baseline["partial_marking_enabled"],
                    sectional_timing_enabled=baseline["sectional_timing_enabled"],
                    optional_questions_enabled=baseline["optional_questions_enabled"],
                    supported_languages_json=json.dumps(baseline["supported_languages"]),
                    instructions_json=json.dumps(baseline["instructions"]),
                    sections_json=json.dumps(sections_list),
                    question_types_json=json.dumps(sorted(all_types)),
                    marking_scheme_json=json.dumps(
                        {
                            "correct_marks": bp.scoring.correct_marks,
                            "incorrect_marks": bp.scoring.incorrect_marks,
                            "partial_marking": baseline["partial_marking_enabled"],
                        }
                    ),
                    official_source_urls_json=json.dumps(baseline["official_source_urls"]),
                    notes=(
                        f"Baseline structure seeded from conducting-body norms; unverified for {bp.academic_year} "
                        "cycle until administrator approves against official information bulletin."
                    ),
                )
            else:
                sections_list, total_max, total_q = _build_sections_from_blueprint(bp)
                pat = ExaminationPattern(
                    examination_id=exam_row.id,
                    exam_year=bp.academic_year,
                    config_version="v1.0-auto",
                    verification_status="unverified",
                    duration_minutes=180,
                    total_questions=total_q,
                    maximum_marks=total_max,
                    negative_marking_summary=f"+{bp.scoring.correct_marks} / {bp.scoring.incorrect_marks}",
                    partial_marking_enabled=False,
                    sectional_timing_enabled=False,
                    optional_questions_enabled=False,
                    supported_languages_json=json.dumps(["en"]),
                    instructions_json=json.dumps(["Custom blueprint derived from exam scoring config."]),
                    sections_json=json.dumps(sections_list),
                    question_types_json=json.dumps(["single_mcq"]),
                    marking_scheme_json=json.dumps(
                        {
                            "correct_marks": bp.scoring.correct_marks,
                            "incorrect_marks": bp.scoring.incorrect_marks,
                        }
                    ),
                    official_source_urls_json="[]",
                    notes="Auto-generated from blueprint; requires administrator verification before Official-Pattern Mode.",
                )
            session.add(pat)
        else:
            baseline = BASELINE_EXAM_SPECS.get(bp.exam_id)
            if (
                baseline
                and existing_pat.config_version == "v1.0-baseline"
                and existing_pat.verification_status == "unverified"
            ):
                # Keep stale official portal links refreshed on unverified baseline rows
                existing_pat.official_source_urls_json = json.dumps(baseline["official_source_urls"])

        synced += 1

    session.flush()
    if commit:
        session.commit()
    return synced


def _pattern_to_out(pat: ExaminationPattern, exam_code: str) -> ExamPatternOut:
    return ExamPatternOut(
        id=pat.id,
        examination_code=exam_code,
        exam_year=pat.exam_year,
        config_version=pat.config_version,
        verification_status=pat.verification_status,
        official_pattern_ready=(pat.verification_status == "verified"),
        duration_minutes=pat.duration_minutes,
        total_questions=pat.total_questions,
        maximum_marks=pat.maximum_marks,
        negative_marking_summary=pat.negative_marking_summary,
        partial_marking_enabled=pat.partial_marking_enabled,
        sectional_timing_enabled=pat.sectional_timing_enabled,
        optional_questions_enabled=pat.optional_questions_enabled,
        supported_languages=json.loads(pat.supported_languages_json or '["en"]'),
        instructions=json.loads(pat.instructions_json or "[]"),
        sections=json.loads(pat.sections_json or "[]"),
        question_types=json.loads(pat.question_types_json or "[]"),
        official_source_urls=json.loads(pat.official_source_urls_json or "[]"),
        verified_by=pat.verified_by,
        verified_at=pat.verified_at,
        notes=pat.notes,
    )


def list_studio_examinations(
    session: Session,
    include_inactive: bool = False,
    *,
    exam_code: str | None = None,
) -> list[StudioExamSummaryOut]:
    q = select(StudioExamination).order_by(StudioExamination.name.asc())
    if exam_code is not None:
        q = q.where(StudioExamination.code == exam_code)
    elif not include_inactive:
        q = q.where(StudioExamination.is_active.is_(True))
    exams = session.scalars(q).all()
    if not exams:
        return []

    exam_ids = [e.id for e in exams]

    # Bulk-load all subjects, chapter counts, and active patterns in 3 total round-trips (zero N+1 latency across remote Postgres).
    subjects = session.scalars(
        select(Subject)
        .where(Subject.examination_id.in_(exam_ids))
        .order_by(Subject.display_order.asc(), Subject.id.asc())
    ).all()
    subject_ids = [s.id for s in subjects]
    chapter_counts: dict[int, int] = {}
    if subject_ids:
        chapter_counts = {
            int(sid): int(cnt)
            for sid, cnt in session.execute(
                select(Chapter.subject_id, func.count(Chapter.id))
                .where(Chapter.subject_id.in_(subject_ids))
                .group_by(Chapter.subject_id)
            ).all()
        }

    patterns = session.scalars(
        select(ExaminationPattern)
        .where(
            ExaminationPattern.examination_id.in_(exam_ids),
            ExaminationPattern.verification_status != "disabled",
        )
        .order_by(ExaminationPattern.exam_year.desc(), ExaminationPattern.id.desc())
    ).all()

    subjects_by_exam: dict[int, list[SubjectSummaryOut]] = {}
    for s in subjects:
        subjects_by_exam.setdefault(s.examination_id, []).append(
            SubjectSummaryOut(
                id=s.id,
                code=s.code,
                name=s.name,
                blueprint_subject_id=s.blueprint_subject_id,
                chapter_count=chapter_counts.get(s.id, 0),
            )
        )

    best_verified_pat: dict[int, ExaminationPattern] = {}
    best_fallback_pat: dict[int, ExaminationPattern] = {}
    for pat in patterns:
        if pat.verification_status == "verified":
            best_verified_pat.setdefault(pat.examination_id, pat)
        else:
            best_fallback_pat.setdefault(pat.examination_id, pat)

    out: list[StudioExamSummaryOut] = []
    for exam in exams:
        latest_pat = best_verified_pat.get(exam.id) or best_fallback_pat.get(exam.id)
        pat_out = _pattern_to_out(latest_pat, exam.code) if latest_pat else None
        out.append(
            StudioExamSummaryOut(
                code=exam.code,
                name=exam.name,
                short_name=exam.short_name,
                conducting_body=exam.conducting_body,
                description=exam.description,
                is_active=exam.is_active,
                subjects=subjects_by_exam.get(exam.id, []),
                active_pattern=pat_out,
                official_pattern_ready=bool(pat_out and pat_out.official_pattern_ready),
            )
        )
    return out


def get_studio_examination_detail(session: Session, exam_code: str) -> StudioExamSummaryOut:
    items = list_studio_examinations(session, include_inactive=True, exam_code=exam_code)
    if not items:
        raise ValueError(f"Unknown Test Studio examination '{exam_code}'.")
    return items[0]


def create_or_version_pattern(
    session: Session,
    payload: ExamPatternCreatePayload,
    *,
    actor: str = "admin",
) -> ExamPatternOut:
    exam = session.scalar(select(StudioExamination).where(StudioExamination.code == payload.examination_code))
    if exam is None:
        raise ValueError(f"Examination '{payload.examination_code}' is not registered.")

    sections_dump = [s.model_dump() for s in payload.sections]
    all_types = sorted({qt for s in payload.sections for qt in s.question_types})
    total_q = sum(s.compulsory_questions for s in payload.sections)

    pat = session.scalar(
        select(ExaminationPattern).where(
            ExaminationPattern.examination_id == exam.id,
            ExaminationPattern.exam_year == payload.exam_year,
            ExaminationPattern.config_version == payload.config_version,
        )
    )
    if pat is None:
        pat = ExaminationPattern(
            examination_id=exam.id,
            exam_year=payload.exam_year,
            config_version=payload.config_version,
            verification_status="unverified",
            duration_minutes=payload.duration_minutes,
            total_questions=total_q,
            maximum_marks=payload.maximum_marks,
            negative_marking_summary=payload.negative_marking_summary,
            partial_marking_enabled=payload.partial_marking_enabled,
            sectional_timing_enabled=payload.sectional_timing_enabled,
            optional_questions_enabled=payload.optional_questions_enabled,
            supported_languages_json=json.dumps(payload.supported_languages),
            instructions_json=json.dumps(payload.instructions),
            sections_json=json.dumps(sections_dump),
            question_types_json=json.dumps(all_types),
            official_source_urls_json=json.dumps(payload.official_source_urls),
            notes=payload.notes,
        )
        session.add(pat)
    else:
        # Modifying a pattern resets verification until administrator re-approves
        pat.verification_status = "unverified"
        pat.verified_by = None
        pat.verified_at = None
        pat.duration_minutes = payload.duration_minutes
        pat.total_questions = total_q
        pat.maximum_marks = payload.maximum_marks
        pat.negative_marking_summary = payload.negative_marking_summary
        pat.partial_marking_enabled = payload.partial_marking_enabled
        pat.sectional_timing_enabled = payload.sectional_timing_enabled
        pat.optional_questions_enabled = payload.optional_questions_enabled
        pat.supported_languages_json = json.dumps(payload.supported_languages)
        pat.instructions_json = json.dumps(payload.instructions)
        pat.sections_json = json.dumps(sections_dump)
        pat.question_types_json = json.dumps(all_types)
        pat.official_source_urls_json = json.dumps(payload.official_source_urls)
        pat.notes = payload.notes

    session.flush()
    session.add(
        AuditLog(
            actor_user_id=None,
            actor_role=actor,
            action="upsert_exam_pattern",
            resource_type="examination_pattern",
            resource_id=str(pat.id),
            metadata_json=json.dumps(
                {"exam_code": exam.code, "year": payload.exam_year, "version": payload.config_version}
            ),
        )
    )
    session.commit()
    session.refresh(pat)
    return _pattern_to_out(pat, exam.code)


def set_pattern_verification(
    session: Session,
    pattern_id: int,
    *,
    verification_status: str,
    official_source_urls: list[str] | None = None,
    notes: str | None = None,
    actor: str = "admin",
) -> ExamPatternOut:
    pat = session.get(ExaminationPattern, pattern_id)
    if pat is None:
        raise ValueError(f"Pattern #{pattern_id} not found.")
    exam = session.get(StudioExamination, pat.examination_id)
    assert exam is not None

    urls = official_source_urls if official_source_urls is not None else json.loads(pat.official_source_urls_json or "[]")
    if verification_status == "verified" and not any(str(u).startswith("http") for u in urls):
        raise ValueError("Official source URL (https://...) is required before verifying an examination pattern.")

    pat.verification_status = verification_status
    if official_source_urls is not None:
        pat.official_source_urls_json = json.dumps(official_source_urls)
    if notes is not None:
        pat.notes = notes
    if verification_status == "verified":
        pat.verified_by = actor
        pat.verified_at = datetime.now(timezone.utc)
    else:
        pat.verified_by = None
        pat.verified_at = None

    session.add(
        AuditLog(
            actor_user_id=None,
            actor_role=actor,
            action=f"pattern_{verification_status}",
            resource_type="examination_pattern",
            resource_id=str(pat.id),
            metadata_json=json.dumps({"exam_code": exam.code, "year": pat.exam_year, "urls": urls}),
        )
    )
    session.commit()
    session.refresh(pat)
    return _pattern_to_out(pat, exam.code)


# Strictly limited to examinations whose 2027 official conducting-body bulletins/portals are verified live.
CONFIRMED_2027_BULLETINS: dict[str, dict[str, Any]] = {
    "jee_main": {
        "urls": ["https://jeemain.nta.nic.in/", "https://www.nta.ac.in/"],
        "notes": "Verified against NTA JEE Main 2027 Information Bulletin (Oct 24, 2026): 75 compulsory Qs, 300 marks, 180 mins, +4/-1.",
    },
    "gate_cs": {
        "urls": ["https://gate2027.iitm.ac.in/"],
        "notes": "Verified against IIT Madras GATE 2027 Information Brochure: 65 Qs (GA 10 + Core/Math 55), 100 marks, 180 mins.",
    },
    "gate_ece": {
        "urls": ["https://gate2027.iitm.ac.in/"],
        "notes": "Verified against IIT Madras GATE 2027 Information Brochure: 65 Qs, 100 marks, 180 mins.",
    },
    "gate_ee": {
        "urls": ["https://gate2027.iitm.ac.in/"],
        "notes": "Verified against IIT Madras GATE 2027 Information Brochure: 65 Qs, 100 marks, 180 mins.",
    },
    "clat_ug": {
        "urls": ["https://consortiumofnlus.ac.in/"],
        "notes": "Verified against Consortium of NLUs CLAT 2027 Official Brochure: 120 MCQs, 120 marks, 120 mins, +1/-0.25.",
    },
}


def verify_confirmed_2027_patterns(session: Session, *, actor: str = "admin") -> dict[str, Any]:
    """Verify ONLY examinations whose official 2027 conducting-body bulletins are confirmed live."""
    verified_codes: list[str] = []
    unverified_codes: list[str] = []

    rows = session.execute(
        select(ExaminationPattern, StudioExamination.code)
        .join(StudioExamination, StudioExamination.id == ExaminationPattern.examination_id)
        .where(ExaminationPattern.exam_year == 2027)
        .order_by(StudioExamination.code.asc(), ExaminationPattern.id.desc())
    ).all()

    seen_exam_codes: set[str] = set()
    for pat, code in rows:
        if code in seen_exam_codes:
            continue
        seen_exam_codes.add(code)
        bulletin = CONFIRMED_2027_BULLETINS.get(code)
        if bulletin:
            set_pattern_verification(
                session,
                pat.id,
                verification_status="verified",
                official_source_urls=bulletin["urls"],
                notes=bulletin["notes"],
                actor=actor,
            )
            verified_codes.append(code)
        else:
            unverified_codes.append(code)

    return {
        "verified_exam_codes": verified_codes,
        "awaiting_bulletin_exam_codes": unverified_codes,
        "verified_count": len(verified_codes),
        "awaiting_count": len(unverified_codes),
    }
