"""Tests for config-driven response sheet parser and /api/predict/{exam_id}/from-response."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.response_parser import ResponseParseError, evaluate_response_sheet
from ml_pipeline.config_loader import CONFIGS_DIR, load_all_exam_configs

SAMPLE_DIGIALM_HTML = """
<!doctype html>
<html>
<body>
  <div class="main-info-pnl">Test Date: 2026-01-24 | Shift: Harder Tough Shift</div>
  <div class="section-cntnr">
    <div class="section-lbl">Section : Physics</div>
    <div class="question-pnl">
      <div class="questionRowTbl">Q.1</div>
      <div>Question ID : 1001</div>
      <table>
        <tr><td class="wrngAns">1. Value A</td></tr>
        <tr><td class="rightAns">2. Value B</td></tr>
      </table>
      <div>Status : Answered</div>
      <div>Chosen Option : 2</div>
    </div>
    <div class="question-pnl">
      <div class="questionRowTbl">Q.2</div>
      <div>Question ID : 1002</div>
      <table>
        <tr><td class="rightAns">1. Option X</td></tr>
        <tr><td class="wrngAns">3. Option Z</td></tr>
      </table>
      <div>Status : Answered</div>
      <div>Chosen Option : 3</div>
    </div>
    <div class="question-pnl">
      <div class="questionRowTbl">Q.3</div>
      <div>Question ID : 1003</div>
      <table>
        <tr><td class="rightAns">4. Answer</td></tr>
      </table>
      <div>Status : Not Answered</div>
      <div>Chosen Option : --</div>
    </div>
  </div>
  <div class="section-cntnr">
    <div class="section-lbl">Section : Chemistry</div>
    <div class="question-pnl">
      <div class="questionRowTbl">Q.4</div>
      <div>Question ID : 2001</div>
      <div>Status : Answered</div>
      <div>Given Answer : 42.0</div>
      <div>Correct Answer : 42</div>
    </div>
  </div>
</body>
</html>
"""


def test_parse_digialm_html_and_negative_marking() -> None:
    configs = load_all_exam_configs(CONFIGS_DIR)
    jee_cfg = configs["jee_main"]

    parsed = evaluate_response_sheet(
        jee_cfg,
        response_text=SAMPLE_DIGIALM_HTML,
        filename="jee_response.html",
    )
    analysis = parsed["response_analysis"]
    assert analysis["detected_format"] == "html"
    assert analysis["total_questions"] == 4
    assert analysis["attempted"] == 3
    assert analysis["correct"] == 2  # Q.1 (2 == rightAns 2) + Q.4 (42.0 == 42)
    assert analysis["incorrect"] == 1  # Q.2 (3 != 1)
    assert analysis["unattempted"] == 1  # Q.3 (--)
    assert analysis["positive_marks"] == 8.0
    assert analysis["negative_marks_deducted"] == 1.0
    assert analysis["raw_net_marks"] == 7.0
    assert analysis["overall_accuracy_pct"] == pytest.approx(66.7, abs=0.2)

    by_sec = {row["subject_id"]: row for row in analysis["section_breakdown"]}
    assert by_sec["physics"]["correct"] == 1
    assert by_sec["physics"]["incorrect"] == 1
    assert by_sec["physics"]["unattempted"] == 1
    assert by_sec["physics"]["net_marks"] == 3.0
    assert by_sec["chemistry"]["correct"] == 1
    assert by_sec["chemistry"]["net_marks"] == 4.0


def test_parse_separate_response_and_answer_key_with_drop() -> None:
    configs = load_all_exam_configs(CONFIGS_DIR)
    clat_cfg = configs["clat_ug"]

    candidate_csv = """question_id,section,chosen
Q1,English Language,A
Q2,Legal Reasoning,C
Q3,Legal Reasoning,B
Q4,Logical Reasoning,--
Q5,Quantitative Techniques,D
"""
    official_key_txt = """Q1: A
Q2: B
Q3: DROP
Q4: C
Q5: D
"""
    parsed = evaluate_response_sheet(
        clat_cfg,
        response_text=candidate_csv,
        answer_key_text=official_key_txt,
        filename="clat_sheet.csv",
    )
    analysis = parsed["response_analysis"]
    assert analysis["detected_format"] == "csv"
    assert analysis["correct"] == 3  # Q1 + Q3(DROP bonus) + Q5
    assert analysis["incorrect"] == 1  # Q2 (-0.25)
    assert analysis["dropped"] == 1
    assert analysis["unattempted"] == 1
    assert analysis["positive_marks"] == 3.0
    assert analysis["negative_marks_deducted"] == 0.25
    assert analysis["raw_net_marks"] == 2.75


def test_ssrf_and_binary_pdf_guards() -> None:
    configs = load_all_exam_configs(CONFIGS_DIR)
    cfg = configs["jee_main"]

    for bad_url in (
        "http://127.0.0.1:8000/health",
        "http://169.254.169.254/latest/meta-data/",
        "file:///etc/passwd",
        "http://localhost:3000/",
    ):
        with pytest.raises(ResponseParseError):
            evaluate_response_sheet(cfg, response_url=bad_url)

    with pytest.raises(ResponseParseError, match="PDF"):
        evaluate_response_sheet(cfg, response_text="%PDF-1.7\nbinary...", filename="sheet.pdf")


def test_inline_text_with_commas_not_misread_as_csv() -> None:
    configs = load_all_exam_configs(CONFIGS_DIR)
    gate_cfg = configs["gate_cs"]

    text_payload = (
        "Q1 [General Aptitude]: Chosen A, Correct A\n"
        "Q2 [General Aptitude]: Chosen B, Correct C\n"
        "Q3 [Engineering Math]: Chosen D, Correct D\n"
        "Q4 [Core CS Subjects]: Chosen 1, Correct 1\n"
        "Q5 [Core CS Subjects]: Chosen 2, Correct 3\n"
    )
    parsed = evaluate_response_sheet(gate_cfg, response_text=text_payload)
    analysis = parsed["response_analysis"]
    assert analysis["detected_format"] == "text"
    assert analysis["total_questions"] == 5
    assert analysis["correct"] == 3
    assert analysis["incorrect"] == 2
    assert analysis["positive_marks"] == 6.0
    assert analysis["negative_marks_deducted"] == pytest.approx(1.32, abs=0.01)
    assert analysis["raw_net_marks"] == pytest.approx(4.68, abs=0.01)


def test_from_response_endpoint_works_for_all_configured_exams() -> None:
    configs = load_all_exam_configs(CONFIGS_DIR)
    assert len(configs) >= 10

    with TestClient(app) as client:
        for exam_id, cfg in configs.items():
            rows = []
            q_num = 1
            for subj in cfg.subjects:
                # Build 3 questions per section: 2 right, 1 wrong (plus 1 skipped on first subject)
                rows.append({"qid": f"Q{q_num}", "section": subj.label, "chosen": "A", "correct": "A"})
                q_num += 1
                rows.append({"qid": f"Q{q_num}", "section": subj.label, "chosen": "B", "correct": "B"})
                q_num += 1
                rows.append({"qid": f"Q{q_num}", "section": subj.label, "chosen": "C", "correct": "D"})
                q_num += 1
            rows.append({"qid": f"Q{q_num}", "section": cfg.subjects[0].label, "chosen": "--", "correct": "A"})

            import json

            resp = client.post(
                f"/api/predict/{exam_id}/from-response",
                json={
                    "response_text": json.dumps({"questions": rows}),
                    "filename": f"{exam_id}.json",
                    "shift_id": cfg.shifts[0].id,
                    "category_id": cfg.categories[0].id,
                },
            )
            assert resp.status_code == 200, f"{exam_id} failed: {resp.text}"
            body = resp.json()
            analysis = body["response_analysis"]
            pred = body["prediction"]

            expected_correct = 2 * len(cfg.subjects)
            expected_incorrect = len(cfg.subjects)
            assert analysis["correct"] == expected_correct
            assert analysis["incorrect"] == expected_incorrect
            assert analysis["unattempted"] == 1
            expected_neg = round(expected_incorrect * abs(cfg.scoring.incorrect_marks), 2)
            assert analysis["negative_marks_deducted"] == pytest.approx(expected_neg, abs=0.05)

            air = pred["air_rank"]
            assert 1 <= air["optimistic"] <= air["expected"] <= air["conservative"] <= cfg.total_candidates
            assert pred["shift_analysis"]["normalized_marks"] is not None
