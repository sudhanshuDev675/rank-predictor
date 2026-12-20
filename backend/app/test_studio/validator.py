"""Independent multi-stage Question Validation Engine (Schema, SymPy Math, Provenance, Secondary Solver, Review Queue)."""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.app.test_studio.ai_generator import (
    DEFAULT_PROVIDER_MODELS,
    BaseLLMProvider,
    _extract_json_object,
)
from backend.app.test_studio.models import (
    AIUsageLog,
    AuditLog,
    Question,
    QuestionGroup,
    QuestionReport,
    QuestionValidation,
    StudioExamination,
    Subject,
    UsageAllowance,
)
from backend.app.test_studio.question_bank import find_duplicate_question, normalize_option_text, normalize_question_text

TIME_SENSITIVE_KEYWORDS = (
    "2024",
    "2025",
    "2026",
    "2027",
    "current affairs",
    "recent",
    "latest",
    "amendment",
    "supreme court",
    "union budget",
    "economic survey",
    "new law",
    "bns",
    "bnss",
    "bsa",
    "g20",
    "summit",
    "nobel prize",
)


def _check_schema_and_types(q: Question) -> tuple[str, float, dict[str, Any], list[str]]:
    issues: list[str] = []
    evidence: dict[str, Any] = {}
    try:
        correct_ans = json.loads(q.correct_answer_json or "{}")
    except ValueError:
        return "failed", 0.0, {"error": "Invalid correct_answer_json"}, ["Malformed correct_answer JSON."]

    if len(q.question_text.strip()) < 8:
        issues.append("Question text is too short or incomplete.")
    if len(q.detailed_solution.strip()) < 5:
        issues.append("Detailed solution is missing or too short.")
    if q.max_marks <= 0 or q.negative_marks < 0 or q.negative_marks > q.max_marks:
        issues.append(f"Inconsistent marking scheme (+{q.max_marks} / -{q.negative_marks}).")

    opts = sorted(q.options, key=lambda o: o.display_order)
    if opts:
        norms = [normalize_option_text(o.option_text) for o in opts]
        if len(norms) != len(set(norms)):
            issues.append("Duplicate answer options found.")

    correct_opt_keys = {o.option_key.strip().upper() for o in opts if o.is_correct}
    ans_keys = {str(k).strip().upper() for k in (correct_ans.get("keys") or [])}

    if q.question_type in {"single_mcq", "assertion_reason", "statement_based", "match_following"}:
        if len(opts) < 2:
            issues.append(f"Question type '{q.question_type}' requires at least 2 options.")
        if len(ans_keys) != 1:
            issues.append(f"Single-choice type '{q.question_type}' must have exactly 1 answer key.")
        if correct_opt_keys and ans_keys != correct_opt_keys:
            issues.append(f"Option is_correct flags {sorted(correct_opt_keys)} disagree with correct_answer.keys {sorted(ans_keys)}.")
    elif q.question_type == "multiple_mcq":
        if len(opts) < 2:
            issues.append("Multiple-correct MCQ requires at least 2 options.")
        if not ans_keys:
            issues.append("Multiple-correct MCQ requires at least 1 correct key.")
        if correct_opt_keys and ans_keys != correct_opt_keys:
            issues.append("Multiple-correct option flags disagree with correct_answer.keys.")
    elif q.question_type in {"numerical", "tita"}:
        raw_val = correct_ans.get("value")
        if raw_val is None or str(raw_val).strip() == "":
            issues.append(f"'{q.question_type}' requires a non-empty 'value' in correct_answer.")
        elif q.question_type == "numerical":
            try:
                float(str(raw_val).strip())
            except ValueError:
                issues.append(f"Numerical answer '{raw_val}' is not a valid number.")

    if q.language == "hi" and not re.search(r"[\u0900-\u097f]", q.question_text):
        issues.append("Language marked as Hindi ('hi'), but question text contains no Devanagari script.")

    evidence["option_count"] = len(opts)
    evidence["issues"] = issues
    if issues:
        return "failed", 0.2, evidence, issues
    return "passed", 0.95, evidence, []


def _check_group_and_diagram(session: Session, q: Question) -> tuple[str, float, dict[str, Any]]:
    if q.group_id is not None:
        grp = session.get(QuestionGroup, q.group_id)
        if grp is None or not grp.stimulus_text.strip():
            return "failed", 0.0, {"reason": "Missing QuestionGroup stimulus."}
        if grp.language != q.language:
            return "needs_review", 0.4, {"reason": f"Language mismatch between group ({grp.language}) and question ({q.language})."}
    if q.question_type in {"diagram_based", "graph_based", "di_set"} and not q.diagram_table_json and q.group_id is None:
        return "needs_review", 0.5, {"reason": f"Question type '{q.question_type}' has no structured diagram/table/group payload."}
    return "passed", 1.0, {"checked": True}


def _check_sympy_math(q: Question) -> tuple[str, float, dict[str, Any]]:
    """Verify explicit arithmetic/algebraic equations in solution and numerical answer consistency using SymPy."""
    import sympy as sp
    from sympy.parsing.sympy_parser import (
        convert_xor,
        implicit_multiplication_application,
        parse_expr,
        standard_transformations,
    )

    transforms = standard_transformations + (implicit_multiplication_application, convert_xor)
    evidence: dict[str, Any] = {"checks": []}
    correct_ans = json.loads(q.correct_answer_json or "{}")

    # 1. Verify numeric/fraction answer consistency with explicit `= <number>` in detailed_solution
    if q.question_type == "numerical":
        try:
            expected_num = float(str(correct_ans.get("value", "")).strip())
        except ValueError:
            return "failed", 0.1, {"error": "Unparseable numerical answer."}

        tol = float(correct_ans.get("tolerance", 0.01) or 0.01)
        # Inspect explicit math expressions inside `$...$` or `= <expr>` in solution
        sol_eqs = re.findall(r"=\s*([-+]?\d+(?:\.\d+)?(?:/\d+(?:\.\d+)?)?)", q.detailed_solution)
        if sol_eqs:
            parsed_vals: list[float] = []
            for raw in sol_eqs:
                try:
                    val = float(sp.N(parse_expr(raw, transformations=transforms)))
                    parsed_vals.append(val)
                except Exception:
                    continue
            if parsed_vals:
                final_sol_val = parsed_vals[-1]
                evidence["solution_final_value"] = final_sol_val
                evidence["expected_value"] = expected_num
                if abs(final_sol_val - expected_num) > max(tol, 1e-2):
                    evidence["mismatch"] = True
                    return "failed", 0.15, evidence
                evidence["checks"].append("numerical_matches_solution_final")

    # 2. Check explicit purely-numeric equations `expr1 = expr2` inside `$...$` blocks via SymPy
    math_spans = re.findall(r"\$([^$]+)\$", q.detailed_solution)
    checked_eqs = 0
    failed_eqs: list[str] = []
    for span in math_spans:
        if "=" not in span or any(ch in span for ch in ("\\", "<", ">")):
            continue
        parts = [p.strip() for p in span.split("=")]
        if len(parts) < 2:
            continue
        # Only verify purely arithmetic/variable-free equality pairs cleanly
        for a, b in zip(parts[:-1], parts[1:]):
            if re.search(r"[a-zA-Z]", a) or re.search(r"[a-zA-Z]", b):
                continue
            try:
                va = sp.N(parse_expr(a, transformations=transforms))
                vb = sp.N(parse_expr(b, transformations=transforms))
                checked_eqs += 1
                if abs(float(va) - float(vb)) > 1e-2:
                    failed_eqs.append(f"{a} ({va}) != {b} ({vb})")
            except Exception:
                continue

    evidence["checked_arithmetic_equalities"] = checked_eqs
    if failed_eqs:
        evidence["failed_equalities"] = failed_eqs
        return "failed", 0.1, evidence

    return "passed", 0.9 if checked_eqs > 0 else 0.75, evidence


def _check_factual_rigor_and_provenance(session: Session, q: Question) -> tuple[str, float, dict[str, Any]]:
    exam = session.get(StudioExamination, q.examination_id)
    subj = session.get(Subject, q.subject_id)
    exam_code = exam.code if exam else ""
    subj_code = subj.code if subj else ""

    low_text = q.question_text.lower()
    is_ca_or_legal = (
        exam_code in {"upsc_prelims", "clat_ug"}
        or "current_affairs" in subj_code
        or "general_awareness" in subj_code
        or "legal" in subj_code
    )
    mentions_time_sensitive = any(kw in low_text for kw in TIME_SENSITIVE_KEYWORDS)

    if is_ca_or_legal and mentions_time_sensitive:
        has_dated_source = bool(q.source_dated_at and q.source_dated_at.strip()) and bool(
            q.source_reference and q.source_reference.strip()
        )
        if not has_dated_source:
            return (
                "needs_review",
                0.4,
                {
                    "reason": "Time-sensitive current affairs / legal / GK claim requires dated authoritative source_reference and source_dated_at before publication."
                },
            )
    return "passed", 0.9, {"time_sensitive_checked": mentions_time_sensitive}


def _run_secondary_solver(
    q: Question,
    solver_provider: BaseLLMProvider,
    model: str | None = None,
) -> tuple[str, float, dict[str, Any]]:
    """Solve independently without exposing stored correct_answer; disagreement forces human review."""
    chosen_model = model or DEFAULT_PROVIDER_MODELS.get(solver_provider.name, DEFAULT_PROVIDER_MODELS["gemini"])["fast"]
    opts_text = "\n".join(f"{o.option_key}. {o.option_text}" for o in sorted(q.options, key=lambda x: x.display_order))
    system_prompt = (
        "You are an independent exam solver verifying question clarity and answer accuracy. "
        "Solve from first principles and return ONLY JSON: {\"keys\": [...], \"value\": null_or_str, \"ambiguous\": bool, \"reason\": \"...\"}."
    )
    user_prompt = f"Question Type: {q.question_type}\nQuestion:\n{q.question_text}\n\nOptions:\n{opts_text}"

    res = solver_provider.generate_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        model=chosen_model,
        max_tokens=1000,
        timeout_seconds=25.0,
    )
    parsed = _extract_json_object(res.raw_text)
    stored = json.loads(q.correct_answer_json or "{}")

    if parsed.get("ambiguous"):
        return "needs_review", 0.3, {"solver": parsed, "cost_inr": res.estimated_cost_inr}

    if q.question_type == "numerical":
        try:
            sv = float(str(parsed.get("value")))
            ev = float(str(stored.get("value")))
            tol = float(stored.get("tolerance", 0.01) or 0.01)
            match = abs(sv - ev) <= max(tol, 1e-2)
        except Exception:
            match = False
    elif q.question_type == "tita":
        match = str(parsed.get("value", "")).strip().lower() == str(stored.get("value", "")).strip().lower()
    else:
        s_keys = {str(k).strip().upper() for k in (parsed.get("keys") or [])}
        e_keys = {str(k).strip().upper() for k in (stored.get("keys") or [])}
        match = bool(e_keys) and s_keys == e_keys

    if not match:
        return "needs_review", 0.25, {"stored": stored, "independent_solver": parsed, "cost_inr": res.estimated_cost_inr}
    return "passed", 0.85, {"independent_solver_agreed": True, "cost_inr": res.estimated_cost_inr}


def validate_question(
    session: Session,
    question_id: int,
    *,
    secondary_solver: BaseLLMProvider | None = None,
    require_human_for_high_rigor: bool = False,
    actor: str = "validator",
) -> dict[str, Any]:
    """Run all validation stages on a question and persist ts_question_validations + final status."""
    q = session.scalar(
        select(Question).options(joinedload(Question.options)).where(Question.id == question_id)
    )
    if q is None:
        raise ValueError(f"Question #{question_id} not found.")

    results: list[dict[str, Any]] = []
    final_status = "validated"

    # Stage 1: Schema & type consistency
    s_status, s_conf, s_ev, s_issues = _check_schema_and_types(q)
    results.append({"validator_type": "schema", "status": s_status, "confidence": s_conf, "evidence": s_ev})
    session.add(
        QuestionValidation(
            question_id=q.id,
            validator_type="schema",
            status=s_status,
            confidence_score=s_conf,
            evidence_json=json.dumps(s_ev),
            notes="; ".join(s_issues) if s_issues else None,
            validated_by=actor,
        )
    )
    if s_status == "failed":
        final_status = "rejected"

    # Stage 2: Group & diagram consistency
    g_status, g_conf, g_ev = _check_group_and_diagram(session, q)
    if g_status != "passed":
        results.append({"validator_type": "group_diagram", "status": g_status, "confidence": g_conf, "evidence": g_ev})
        session.add(
            QuestionValidation(
                question_id=q.id,
                validator_type="schema",
                status=g_status,
                confidence_score=g_conf,
                evidence_json=json.dumps(g_ev),
                notes=g_ev.get("reason"),
                validated_by=actor,
            )
        )
        if g_status == "failed":
            final_status = "rejected"
        elif final_status == "validated":
            final_status = "flagged_review"

    # Stage 3: SymPy math & numerical verification
    m_status, m_conf, m_ev = _check_sympy_math(q)
    results.append({"validator_type": "sympy", "status": m_status, "confidence": m_conf, "evidence": m_ev})
    session.add(
        QuestionValidation(
            question_id=q.id,
            validator_type="sympy",
            status=m_status,
            confidence_score=m_conf,
            evidence_json=json.dumps(m_ev),
            validated_by=actor,
        )
    )
    if m_status == "failed":
        final_status = "flagged_review" if final_status != "rejected" else "rejected"

    # Stage 4: Duplicate re-check excluding self
    dup, dup_reason, dup_sim = find_duplicate_question(session, examination_id=q.examination_id, question_text=q.question_text)
    if dup is not None and dup.id != q.id:
        d_ev = {"duplicate_of": dup.public_uid, "reason": dup_reason, "similarity": dup_sim}
        results.append({"validator_type": "duplicate", "status": "failed", "confidence": 1.0, "evidence": d_ev})
        session.add(
            QuestionValidation(
                question_id=q.id,
                validator_type="duplicate",
                status="failed",
                confidence_score=1.0,
                evidence_json=json.dumps(d_ev),
                validated_by=actor,
            )
        )
        final_status = "rejected"

    # Stage 5: Current-affairs / legal / high-rigor provenance check
    p_status, p_conf, p_ev = _check_factual_rigor_and_provenance(session, q)
    if p_status != "passed" or require_human_for_high_rigor:
        note_reason = p_ev.get("reason") or "High-rigor subject flagged for human review."
        results.append({"validator_type": "provenance", "status": "needs_review", "confidence": p_conf, "evidence": p_ev})
        session.add(
            QuestionValidation(
                question_id=q.id,
                validator_type="human",
                status="needs_review",
                confidence_score=p_conf,
                evidence_json=json.dumps(p_ev),
                notes=note_reason,
                validated_by=actor,
            )
        )
        if final_status == "validated":
            final_status = "flagged_review"

    # Stage 6: Independent secondary solver (disagreement forces review; agreement never overrides deterministic failure)
    if secondary_solver is not None and final_status != "rejected":
        try:
            sv_status, sv_conf, sv_ev = _run_secondary_solver(q, secondary_solver)
        except Exception as exc:
            sv_status, sv_conf, sv_ev = "needs_review", 0.0, {"error": str(exc)}
        results.append({"validator_type": "secondary_solver", "status": sv_status, "confidence": sv_conf, "evidence": sv_ev})
        session.add(
            QuestionValidation(
                question_id=q.id,
                validator_type="secondary_solver",
                status=sv_status,
                confidence_score=sv_conf,
                evidence_json=json.dumps(sv_ev),
                validated_by=actor,
            )
        )
        if sv_ev.get("cost_inr"):
            session.add(
                AIUsageLog(
                    job_id=f"val_{q.public_uid}",
                    provider=secondary_solver.name,
                    model="secondary_solver",
                    operation="independent_validation",
                    estimated_cost_inr=float(sv_ev["cost_inr"]),
                    status="success",
                )
            )
        if sv_status != "passed" and final_status == "validated":
            final_status = "flagged_review"

    q.validation_status = final_status
    session.add(
        AuditLog(
            actor_role=actor,
            action="question_validated_pipeline",
            resource_type="question",
            resource_id=q.public_uid,
            metadata_json=json.dumps({"final_status": final_status}),
        )
    )
    session.commit()
    return {"question_id": q.id, "public_uid": q.public_uid, "validation_status": final_status, "stages": results}


def admin_review_question(
    session: Session,
    question_id: int,
    *,
    decision: str,
    notes: str | None = None,
    actor: str = "admin",
) -> dict[str, Any]:
    if decision not in {"validated", "rejected", "flagged_review"}:
        raise ValueError("Decision must be 'validated', 'rejected', or 'flagged_review'.")
    q = session.get(Question, question_id)
    if q is None:
        raise ValueError(f"Question #{question_id} not found.")

    q.validation_status = decision
    session.add(
        QuestionValidation(
            question_id=q.id,
            validator_type="human",
            status="passed" if decision == "validated" else ("failed" if decision == "rejected" else "needs_review"),
            confidence_score=1.0 if decision == "validated" else 0.0,
            evidence_json=json.dumps({"decision": decision}),
            notes=notes,
            validated_by=actor,
        )
    )
    session.add(
        AuditLog(
            actor_role=actor,
            action="admin_question_review",
            resource_type="question",
            resource_id=q.public_uid,
            metadata_json=json.dumps({"decision": decision, "notes": notes}),
        )
    )
    session.commit()
    return {"question_id": q.id, "public_uid": q.public_uid, "validation_status": q.validation_status}


def report_question_defect(
    session: Session,
    *,
    question_id: int,
    user_id: int | None,
    test_paper_id: int | None,
    reason: str,
    details: str | None = None,
) -> dict[str, Any]:
    q = session.get(Question, question_id)
    if q is None:
        raise ValueError(f"Question #{question_id} not found.")
    q.reported_error_count += 1
    rep = QuestionReport(
        user_id=user_id,
        question_id=q.id,
        test_paper_id=test_paper_id,
        reason=reason.strip(),
        details=details.strip() if details else None,
        status="open",
    )
    session.add(rep)
    session.commit()
    session.refresh(rep)
    return {"report_id": rep.id, "question_id": q.id, "status": rep.status}


def resolve_question_report(
    session: Session,
    report_id: int,
    *,
    confirm_defect: bool,
    notes: str | None = None,
    actor: str = "admin",
) -> dict[str, Any]:
    """Resolve reported defect; if confirmed, reject faulty question and grant free regeneration allowance."""
    rep = session.get(QuestionReport, report_id)
    if rep is None:
        raise ValueError(f"QuestionReport #{report_id} not found.")
    if rep.status != "open":
        raise ValueError(f"Report #{report_id} is already '{rep.status}'.")

    now = datetime.now(timezone.utc)
    rep.resolved_by = actor
    rep.resolved_at = now
    allowance_restored = False

    if confirm_defect:
        rep.status = "confirmed_defect"
        rep.replacement_issued = True
        q = session.get(Question, rep.question_id)
        if q is not None:
            q.validation_status = "rejected"
            q.is_active = False
        if rep.user_id is not None:
            allowance = session.scalar(
                select(UsageAllowance)
                .where(UsageAllowance.user_id == rep.user_id)
                .order_by(UsageAllowance.period_end.desc())
            )
            if allowance is not None:
                allowance.regenerations_limit += 1
                allowance_restored = True
    else:
        rep.status = "dismissed"

    session.add(
        AuditLog(
            actor_role=actor,
            action="resolve_question_report",
            resource_type="question_report",
            resource_id=str(rep.id),
            metadata_json=json.dumps(
                {"confirm_defect": confirm_defect, "notes": notes, "allowance_restored": allowance_restored}
            ),
        )
    )
    session.commit()
    return {
        "report_id": rep.id,
        "status": rep.status,
        "replacement_issued": rep.replacement_issued,
        "allowance_restored": allowance_restored,
    }
