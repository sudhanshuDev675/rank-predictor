"""Printable A4 PDF generation, anti-clipping layout, Hindi/English Unicode support, and signed download tokens."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fpdf import FPDF
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.app.test_studio.assembler import serialize_test_paper
from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.models import (
    Question,
    QuestionOption,
    StudioExamination,
    TestPaper,
    TestQuestion,
)

PDFDocType = Literal["question_paper", "answer_key", "detailed_solutions", "combined"]
PDFLayout = Literal["single", "two_column"]

FONTS_DIR = Path(__file__).resolve().parents[2] / "assets" / "fonts"
NOTO_REGULAR = FONTS_DIR / "NotoSans-Regular.ttf"
NOTO_BOLD = FONTS_DIR / "NotoSans-Bold.ttf"
NOTO_DEVANAGARI = FONTS_DIR / "NotoSansDevanagari-Regular.ttf"

_PDF_EXECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix="ts-pdf")


@dataclass
class PDFExportJob:
    job_id: str
    paper_uid: str
    doc_type: PDFDocType
    paper_set: str
    layout: PDFLayout
    status: str = "pending"  # pending | completed | failed
    pdf_bytes: bytes | None = None
    filename: str = "test-paper.pdf"
    error: str | None = None
    created_at: float = field(default_factory=time.time)


_PDF_JOBS: dict[str, PDFExportJob] = {}
_PDF_CACHE: dict[tuple[str, str, str, str, str], bytes] = {}


def _get_pdf_signing_secret() -> bytes:
    secret = (
        os.environ.get("TEST_STUDIO_PDF_SECRET")
        or os.environ.get("AUTH_SECRET")
        or os.environ.get("RANK_PREDICTOR_ADMIN_KEY")
        or "examrank-dev-pdf-secret-change-me"
    ).strip()
    return secret.encode("utf-8")


def paper_set_seed(paper_uid: str, paper_set: str) -> int | None:
    clean_set = paper_set.strip().upper()
    if clean_set == "A":
        return None
    digest = hashlib.sha256(f"{paper_uid}:{clean_set}".encode("utf-8")).digest()
    return int.from_bytes(digest[:4], "little")


def create_signed_pdf_token(
    paper_uid: str,
    *,
    doc_type: PDFDocType,
    paper_set: str,
    layout: PDFLayout,
    expires_in_seconds: int = 900,
    owner_user_id: int | None = None,
) -> tuple[str, int]:
    exp = int(time.time()) + expires_in_seconds
    owner_part = str(owner_user_id) if owner_user_id is not None else "public"
    msg = f"{paper_uid}:{doc_type}:{paper_set.upper()}:{layout}:{owner_part}:{exp}".encode("utf-8")
    sig = hmac.new(_get_pdf_signing_secret(), msg, hashlib.sha256).hexdigest()
    return sig, exp


def verify_signed_pdf_token(
    paper_uid: str,
    *,
    doc_type: str,
    paper_set: str,
    layout: str,
    exp: int,
    sig: str,
    owner_user_id: int | None = None,
) -> bool:
    if exp < int(time.time()) or not sig:
        return False
    owner_part = str(owner_user_id) if owner_user_id is not None else "public"
    msg = f"{paper_uid}:{doc_type}:{paper_set.upper()}:{layout}:{owner_part}:{exp}".encode("utf-8")
    expected = hmac.new(_get_pdf_signing_secret(), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig)


_LATEX_REPLACEMENTS: tuple[tuple[str, str], ...] = (
    (r"\\times", "×"),
    (r"\\cdot", "·"),
    (r"\\div", "÷"),
    (r"\\pm", "±"),
    (r"\\mp", "∓"),
    (r"\\leq", "≤"),
    (r"\\geq", "≥"),
    (r"\\neq", "≠"),
    (r"\\approx", "≈"),
    (r"\\equiv", "≡"),
    (r"\\rightarrow", "→"),
    (r"\\to", "→"),
    (r"\\Rightarrow", "⇒"),
    (r"\\leftrightarrow", "↔"),
    (r"\\infty", "∞"),
    (r"\\degree", "°"),
    (r"\^\{\\circ\}", "°"),
    (r"\\circ", "°"),
    (r"\\alpha", "α"),
    (r"\\beta", "β"),
    (r"\\gamma", "γ"),
    (r"\\delta", "δ"),
    (r"\\Delta", "Δ"),
    (r"\\theta", "θ"),
    (r"\\lambda", "λ"),
    (r"\\mu", "μ"),
    (r"\\pi", "π"),
    (r"\\sigma", "σ"),
    (r"\\omega", "ω"),
    (r"\\Omega", "Ω"),
    (r"\\epsilon", "ε"),
    (r"\\phi", "φ"),
    (r"\\rho", "ρ"),
    (r"\\sum", "Σ"),
    (r"\\int", "∫"),
    (r"\\partial", "∂"),
    (r"\\,", " "),
    (r"\\;", " "),
    (r"\\!", ""),
)


def format_math_for_pdf(text: str) -> str:
    """Convert common inline/block LaTeX math into clean Unicode readable in print PDFs."""
    if not text:
        return ""
    s = text.replace("\r\n", "\n")
    s = re.sub(r"\$\$?", "", s)
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\mathrm\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\mathbf\{([^}]*)\}", r"\1", s)
    # Convert \frac{a}{b} iteratively for simple nested expressions
    for _ in range(3):
        s = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1)/(\2)", s)
    s = re.sub(r"\\sqrt\{([^{}]+)\}", r"√(\1)", s)
    for pat, rep in _LATEX_REPLACEMENTS:
        s = re.sub(pat, rep, s)
    s = re.sub(r"\^\{([^{}]+)\}", r"^\1", s)
    s = re.sub(r"_\{([^{}]+)\}", r"_\1", s)
    s = s.replace("{", "").replace("}", "")
    return re.sub(r"[ \t]{2,}", " ", s).strip()


class ExamPaperPDF(FPDF):
    def __init__(self, *, header_title: str, doc_label: str, paper_set: str) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.header_title = header_title
        self.doc_label = doc_label
        self.paper_set = paper_set
        self.has_noto = NOTO_REGULAR.exists() and NOTO_BOLD.exists()
        self.has_devanagari = NOTO_DEVANAGARI.exists()
        self.set_auto_page_break(auto=True, margin=15)
        self.set_margins(14, 16, 14)

        if self.has_noto:
            self.add_font("NotoSans", "", str(NOTO_REGULAR))
            self.add_font("NotoSans", "B", str(NOTO_BOLD))
            if self.has_devanagari:
                self.add_font("NotoDevanagari", "", str(NOTO_DEVANAGARI))
                self.set_fallback_fonts(["NotoDevanagari"])
            self.base_font = "NotoSans"
        else:
            self.base_font = "Helvetica"

    def safe_text(self, text: str) -> str:
        clean = format_math_for_pdf(text)
        if self.has_noto:
            return clean
        return clean.encode("latin-1", "replace").decode("latin-1")

    def header(self) -> None:
        if self.page_no() == 1:
            return
        self.set_font(self.base_font, "B", 8)
        self.set_text_color(90, 103, 125)
        compact_title = self.header_title if len(self.header_title) <= 52 else f"{self.header_title[:49].rstrip()}..."
        self.cell(125, 6, self.safe_text(f"ExamRankPredictor.in  |  {compact_title}"), align="L")
        self.cell(0, 6, self.safe_text(f"{self.doc_label}  |  Set {self.paper_set}"), align="R", new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(220, 226, 236)
        self.line(14, self.get_y(), 196, self.get_y())
        self.ln(2)

    def footer(self) -> None:
        self.set_y(-12)
        self.set_font(self.base_font, "", 8)
        self.set_text_color(105, 117, 138)
        self.cell(
            120,
            6,
            self.safe_text("Generated by ExamRank Test Studio (examrankpredictor.in) — Practice & Study Use"),
            align="L",
        )
        self.cell(0, 6, f"Page {self.page_no()} of {{nb}}", align="R")


def _estimate_lines(text: str, chars_per_line: int) -> int:
    lines = 0
    for para in text.split("\n"):
        lines += max(1, (len(para) + chars_per_line - 1) // max(1, chars_per_line))
    return lines


def _format_correct_answer_label(q: Question) -> str:
    raw = json.loads(q.correct_answer_json or "{}")
    if raw.get("keys"):
        return ", ".join(str(k).upper() for k in raw["keys"])
    if raw.get("value") is not None:
        return str(raw["value"])
    return "-"


def generate_test_paper_pdf(
    session: Session,
    public_uid: str,
    *,
    doc_type: PDFDocType = "question_paper",
    paper_set: str = "A",
    layout: PDFLayout = "single",
) -> tuple[bytes, str]:
    """Render an A4 printable PDF cleanly, strictly separating answers from Question Paper mode."""
    clean_set = (paper_set or "A").strip().upper()[:2]
    if clean_set not in {"A", "B", "C", "D"}:
        clean_set = "A"

    seed = paper_set_seed(public_uid, clean_set)
    paper_data = serialize_test_paper(
        session,
        public_uid,
        include_answers=False,
        shuffle_options_seed=seed,
    )

    doc_titles = {
        "question_paper": "Question Paper",
        "answer_key": "Answer Key",
        "detailed_solutions": "Detailed Solutions",
        "combined": "Combined Practice Copy",
    }
    doc_label = doc_titles[doc_type]

    pdf = ExamPaperPDF(
        header_title=paper_data["title"],
        doc_label=doc_label,
        paper_set=clean_set,
    )
    pdf.alias_nb_pages()
    pdf.add_page()

    # Cover / Top Banner
    pdf.set_fill_color(16, 27, 51)  # Deep Navy #101B33
    pdf.set_text_color(255, 255, 255)
    pdf.set_font(pdf.base_font, "B", 14)
    pdf.cell(0, 10, pdf.safe_text("ExamRankPredictor.in  —  ExamRank Test Studio"), fill=True, align="C", new_x="LMARGIN", new_y="NEXT")

    pdf.set_fill_color(238, 242, 249)
    pdf.set_text_color(16, 27, 51)
    pdf.set_font(pdf.base_font, "B", 10.5)
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(
        pdf.epw,
        6,
        pdf.safe_text(f"{paper_data['examination_name']}  |  {paper_data['title']}  (Set {clean_set} — {doc_label})"),
        fill=True,
        align="C",
        padding=(1.5, 3, 1.5, 3),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # Metadata bar: Date, Duration, Max Marks, Questions
    pdf.set_font(pdf.base_font, "", 9)
    pdf.set_text_color(32, 43, 60)
    date_str = datetime.now(timezone.utc).strftime("%d %b %Y")
    pdf.ln(2)
    pdf.cell(48, 6, pdf.safe_text(f"Test Date: {date_str}"), border=1)
    pdf.cell(44, 6, pdf.safe_text(f"Duration: {paper_data['duration_minutes']} mins"), border=1)
    pdf.cell(44, 6, pdf.safe_text(f"Questions: {paper_data['total_questions']}"), border=1)
    pdf.cell(0, 6, pdf.safe_text(f"Max Marks: {paper_data['maximum_marks']:g}"), border=1, new_x="LMARGIN", new_y="NEXT")

    if doc_type in {"question_paper", "combined"}:
        pdf.cell(112, 7, pdf.safe_text("Student Name: _______________________________________"), border=1)
        pdf.cell(0, 7, pdf.safe_text("Roll No: ____________________"), border=1, new_x="LMARGIN", new_y="NEXT")

    # Official pattern notice & candidate instructions
    pdf.ln(2)
    pdf.set_font(pdf.base_font, "B", 9)
    pdf.set_text_color(52, 120, 246)
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(pdf.epw, 5, pdf.safe_text(paper_data["mode_notice"]), new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(60, 72, 90)
    pdf.set_font(pdf.base_font, "", 8.5)
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(
        pdf.epw,
        4.5,
        pdf.safe_text(
            "Instructions: 1) Read each question carefully before answering. "
            "2) Marks and negative marking are shown alongside each question. "
            "3) Practice scores and derived rank estimates are indicative and distinct from official exam results."
        ),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(2)

    # Render Question Paper content when doc_type is question_paper or combined
    if doc_type in {"question_paper", "combined"}:
        current_section = None
        rendered_group_ids: set[int] = set()
        col_width = 88.0 if layout == "two_column" else 182.0
        left_x = 14.0
        right_x = 108.0
        active_col = 0
        col_start_y = pdf.get_y()

        def ensure_space(needed_mm: float) -> None:
            nonlocal active_col, col_start_y
            page_limit = 278.0
            if pdf.get_y() + needed_mm <= page_limit:
                return
            if layout == "two_column" and active_col == 0:
                active_col = 1
                pdf.set_xy(right_x, col_start_y)
            else:
                pdf.add_page()
                active_col = 0
                col_start_y = pdf.get_y()
                pdf.set_x(left_x)

        for q in paper_data["questions"]:
            sec = q.get("section_name") or q.get("subject_name") or "General"
            if sec != current_section:
                if layout == "two_column" and active_col == 1:
                    pdf.add_page()
                    active_col = 0
                current_section = sec
                pdf.set_x(left_x)
                pdf.ln(1)
                pdf.set_fill_color(241, 245, 249)
                pdf.set_font(pdf.base_font, "B", 10)
                pdf.set_text_color(16, 27, 51)
                pdf.cell(0, 7, pdf.safe_text(f"SECTION: {sec}"), fill=True, new_x="LMARGIN", new_y="NEXT")
                pdf.ln(1)
                col_start_y = pdf.get_y()
                active_col = 0

            # Shared passage / DI / diagram group header once
            grp = q.get("group")
            if grp and grp.get("id") and grp["id"] not in rendered_group_ids:
                rendered_group_ids.add(grp["id"])
                stim = pdf.safe_text(grp.get("stimulus_text") or "")
                est_h = 12 + _estimate_lines(stim, 46 if layout == "two_column" else 95) * 4.5
                ensure_space(min(est_h, 90.0))
                x_pos = right_x if (layout == "two_column" and active_col == 1) else left_x
                pdf.set_x(x_pos)
                pdf.set_fill_color(248, 250, 252)
                pdf.set_draw_color(203, 213, 225)
                pdf.set_font(pdf.base_font, "B", 8.5)
                pdf.set_text_color(30, 58, 138)
                pdf.multi_cell(col_width, 4.5, pdf.safe_text(f"[{grp['group_type'].upper()}] {grp['title']}"), border="LTR", fill=True)
                pdf.set_x(x_pos)
                pdf.set_font(pdf.base_font, "", 8.5)
                pdf.set_text_color(32, 43, 60)
                pdf.multi_cell(col_width, 4.3, stim, border="LBR", fill=True)
                pdf.ln(1.5)

            stem = pdf.safe_text(q["question_text"])
            chars_line = 48 if layout == "two_column" else 96
            opts = q.get("options") or []
            needed_mm = (
                7
                + _estimate_lines(stem, chars_line) * 4.6
                + sum(max(1, _estimate_lines(pdf.safe_text(o["option_text"]), chars_line - 6)) * 4.4 for o in opts)
                + 6
            )
            ensure_space(min(needed_mm, 110.0))

            x_pos = right_x if (layout == "two_column" and active_col == 1) else left_x
            pdf.set_x(x_pos)
            pdf.set_font(pdf.base_font, "B", 9.5)
            pdf.set_text_color(16, 27, 51)
            q_hdr = f"Q{q['question_number']}. [+{q['max_marks']:g} / -{q['negative_marks']:g}]"
            pdf.multi_cell(col_width, 4.8, pdf.safe_text(q_hdr))

            pdf.set_x(x_pos)
            pdf.set_font(pdf.base_font, "", 9.2)
            pdf.set_text_color(32, 43, 60)
            pdf.multi_cell(col_width, 4.6, stem)

            diag = q.get("diagram_table_data")
            if diag and isinstance(diag, dict) and diag.get("headers") and diag.get("rows"):
                pdf.set_x(x_pos)
                pdf.set_font(pdf.base_font, "", 8.0)
                headers = " | ".join(str(h) for h in diag["headers"])
                pdf.multi_cell(col_width, 4.0, pdf.safe_text(headers))
                for row in diag["rows"][:8]:
                    pdf.set_x(x_pos)
                    pdf.multi_cell(col_width, 4.0, pdf.safe_text(" | ".join(str(c) for c in row)))

            for opt in opts:
                pdf.set_x(x_pos + 3)
                pdf.set_font(pdf.base_font, "", 9.0)
                pdf.multi_cell(col_width - 3, 4.4, pdf.safe_text(f"({opt['option_key']}) {opt['option_text']}"))
            pdf.ln(2.2)

    # Fetch stored correct answers + solutions cleanly ONLY when requested doc_type permits
    if doc_type in {"answer_key", "detailed_solutions", "combined"}:
        paper_row = session.scalar(select(TestPaper).where(TestPaper.public_uid == public_uid))
        assert paper_row is not None
        tq_rows = session.scalars(
            select(TestQuestion)
            .where(TestQuestion.test_paper_id == paper_row.id)
            .order_by(TestQuestion.display_order.asc(), TestQuestion.question_number.asc())
        ).all()

        q_ids = [int(tq.question_id) for tq in tq_rows]
        q_map: dict[int, Question] = (
            {
                q.id: q
                for q in session.scalars(
                    select(Question).options(joinedload(Question.options)).where(Question.id.in_(q_ids))
                )
                .unique()
                .all()
            }
            if q_ids
            else {}
        )

        # Reconstruct shuffled option key mapping if paper_set != A so Answer Key matches Set B/C/D!
        shuffled_key_lookup: dict[int, str] = {}
        for item, tq in zip(paper_data["questions"], tq_rows):
            q_obj = q_map.get(tq.question_id)
            if q_obj is None:
                continue
            orig_opts = list(q_obj.options)
            orig_correct_texts = {o.option_text.strip() for o in orig_opts if o.is_correct}
            if orig_correct_texts and item.get("options"):
                # Match by display label position A/B/C/D after shuffling in paper_data["questions"]
                matched_keys = []
                for idx_opt, rendered_opt in enumerate(item["options"]):
                    label_key = chr(ord("A") + idx_opt) if idx_opt < 26 else rendered_opt["option_key"]
                    if rendered_opt["option_text"].strip() in orig_correct_texts:
                        matched_keys.append(label_key if seed is not None else rendered_opt["option_key"])
                shuffled_key_lookup[tq.question_number] = ", ".join(matched_keys) or _format_correct_answer_label(q_obj)
            else:
                shuffled_key_lookup[tq.question_number] = _format_correct_answer_label(q_obj)

        if doc_type == "combined":
            pdf.add_page()

        if doc_type in {"answer_key", "combined"}:
            pdf.set_font(pdf.base_font, "B", 11)
            pdf.set_text_color(16, 27, 51)
            pdf.cell(0, 8, pdf.safe_text(f"OFFICIAL PRACTICE ANSWER KEY (SET {clean_set})"), new_x="LMARGIN", new_y="NEXT")
            pdf.set_fill_color(238, 242, 249)
            pdf.set_font(pdf.base_font, "B", 9)
            pdf.cell(22, 6.5, "Q. No.", border=1, fill=True)
            pdf.cell(62, 6.5, "Section", border=1, fill=True)
            pdf.cell(32, 6.5, "Type", border=1, fill=True)
            pdf.cell(44, 6.5, "Correct Answer", border=1, fill=True)
            pdf.cell(0, 6.5, "Marks", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")

            pdf.set_font(pdf.base_font, "", 9)
            for item, tq in zip(paper_data["questions"], tq_rows):
                ans_lbl = shuffled_key_lookup.get(tq.question_number, "-")
                pdf.cell(22, 6, f"Q{tq.question_number}", border=1)
                pdf.cell(62, 6, pdf.safe_text((tq.section_name or "General")[:34]), border=1)
                pdf.cell(32, 6, pdf.safe_text(item["question_type"][:18]), border=1)
                pdf.cell(44, 6, pdf.safe_text(ans_lbl[:24]), border=1)
                pdf.cell(0, 6, f"+{tq.max_marks:g} / -{tq.negative_marks:g}", border=1, new_x="LMARGIN", new_y="NEXT")
            pdf.ln(4)

        if doc_type in {"detailed_solutions", "combined"}:
            if doc_type == "combined":
                pdf.add_page()
            pdf.set_font(pdf.base_font, "B", 11)
            pdf.set_text_color(16, 27, 51)
            pdf.cell(0, 8, pdf.safe_text(f"STEP-BY-STEP DETAILED SOLUTIONS (SET {clean_set})"), new_x="LMARGIN", new_y="NEXT")

            for item, tq in zip(paper_data["questions"], tq_rows):
                q_obj = q_map.get(tq.question_id)
                if q_obj is None:
                    continue
                ans_lbl = shuffled_key_lookup.get(tq.question_number, "-")
                sol_text = pdf.safe_text(q_obj.detailed_solution)
                needed = 16 + _estimate_lines(sol_text, 94) * 4.5
                if pdf.get_y() + min(needed, 90) > 276:
                    pdf.add_page()

                pdf.set_font(pdf.base_font, "B", 9.5)
                pdf.set_text_color(22, 163, 106)
                pdf.set_x(pdf.l_margin)
                pdf.multi_cell(
                    pdf.epw,
                    5,
                    pdf.safe_text(f"Q{tq.question_number}. Answer: {ans_lbl}  |  {item['subject_name']}"),
                    new_x="LMARGIN",
                    new_y="NEXT",
                )
                pdf.set_font(pdf.base_font, "", 9)
                pdf.set_text_color(32, 43, 60)
                pdf.set_x(pdf.l_margin)
                pdf.multi_cell(pdf.epw, 4.5, sol_text, new_x="LMARGIN", new_y="NEXT")
                pdf.ln(2.5)

    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", paper_data["title"].lower()).strip("-")[:48] or "paper"
    filename = f"{safe_slug}-set-{clean_set.lower()}-{doc_type}.pdf"
    raw_bytes = bytes(pdf.output())
    return raw_bytes, filename


def _build_pdf_worker(job_id: str) -> None:
    job = _PDF_JOBS[job_id]
    try:
        with get_db_session() as session:
            pdf_bytes, filename = generate_test_paper_pdf(
                session,
                job.paper_uid,
                doc_type=job.doc_type,
                paper_set=job.paper_set,
                layout=job.layout,
            )
            cache_key = (job.paper_uid, job.doc_type, job.paper_set, job.layout, "v1")
            _PDF_CACHE[cache_key] = pdf_bytes
            job.pdf_bytes = pdf_bytes
            job.filename = filename
            job.status = "completed"
    except Exception as exc:
        job.status = "failed"
        job.error = str(exc)


def submit_pdf_export_job(
    paper_uid: str,
    *,
    doc_type: PDFDocType = "question_paper",
    paper_set: str = "A",
    layout: PDFLayout = "single",
) -> PDFExportJob:
    job_id = f"pdf_{uuid.uuid4().hex[:14]}"
    job = PDFExportJob(
        job_id=job_id,
        paper_uid=paper_uid,
        doc_type=doc_type,
        paper_set=paper_set.upper(),
        layout=layout,
    )
    _PDF_JOBS[job_id] = job
    fut: Future[None] = _PDF_EXECUTOR.submit(_build_pdf_worker, job_id)
    # Wait briefly (up to 1.5s) so fast exports complete inline while still supporting background polling
    try:
        fut.result(timeout=5.0)
    except Exception:
        pass
    return job


def get_pdf_export_job(job_id: str) -> PDFExportJob | None:
    return _PDF_JOBS.get(job_id)
