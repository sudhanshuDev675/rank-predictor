"""Integration tests for exam registry, LightGBM quantile training, prediction, and Admin CRUD."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.config import CONFIGS_DIR, SCHEMA_PATH
from backend.app.main import create_app
from backend.app.registry import ExamRegistry


@pytest.fixture()
def isolated_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("RANK_PREDICTOR_ADMIN_KEY", "test-admin-passkey")
    configs_dir = tmp_path / "configs"
    models_dir = tmp_path / "models"
    configs_dir.mkdir()
    models_dir.mkdir()

    shutil.copy2(SCHEMA_PATH, configs_dir / "schema.json")
    shutil.copy2(CONFIGS_DIR / "jee_main.json", configs_dir / "jee_main.json")
    shutil.copy2(CONFIGS_DIR / "neet_ug.json", configs_dir / "neet_ug.json")

    app = create_app()
    with TestClient(app) as client:
        registry = ExamRegistry(
            configs_dir=configs_dir,
            models_dir=models_dir,
            schema_path=configs_dir / "schema.json",
        )
        registry.refresh()
        app.state.registry = registry
        yield client


def test_list_exams_and_health(isolated_client: TestClient) -> None:
    resp = isolated_client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["exams_loaded"] == 2

    exams = isolated_client.get("/api/exams").json()
    assert {e["exam_id"] for e in exams} == {"jee_main", "neet_ug"}


def test_admin_create_train_predict_and_delete(isolated_client: TestClient) -> None:
    sample_exam = {
        "exam_id": "gate_cs",
        "display_name": "GATE Computer Science",
        "short_name": "GATE CS",
        "conducting_body": "IIT",
        "academic_year": 2026,
        "total_candidates": 145000,
        "description": "Graduate Aptitude Test in Engineering — CS.",
        "theme_accent": "#7c3aed",
        "is_active": True,
        "scoring": {
            "total_max_marks": 100,
            "min_possible_marks": -33,
            "correct_marks": 2,
            "incorrect_marks": -0.66,
            "rank_scale": "AIR",
        },
        "subjects": [
            {
                "id": "general_aptitude",
                "label": "General Aptitude",
                "max_marks": 15,
                "min_marks": -5,
                "weight": 0.15,
                "difficulty_sensitivity": 0.8,
                "tie_breaker_priority": 2,
            },
            {
                "id": "core_cs",
                "label": "Core CS & Math",
                "max_marks": 85,
                "min_marks": -28,
                "weight": 0.85,
                "difficulty_sensitivity": 1.1,
                "tie_breaker_priority": 1,
            },
        ],
        "shifts": [
            {
                "id": "forenoon_moderate",
                "label": "Forenoon Session (Moderate)",
                "difficulty_index": 0.0,
                "mean_shift_offset": 0.0,
                "std_scale": 1.0,
                "candidate_share": 0.5,
            },
            {
                "id": "afternoon_tough",
                "label": "Afternoon Session (Tough)",
                "difficulty_index": 0.6,
                "mean_shift_offset": -5.5,
                "std_scale": 0.94,
                "candidate_share": 0.5,
            },
        ],
        "categories": [
            {
                "id": "GEN",
                "label": "General",
                "population_share": 0.45,
                "cutoff_percentile": 83.0,
                "rank_ratio_multiplier": 1.0,
            },
            {
                "id": "OBC_NCL",
                "label": "OBC-NCL",
                "population_share": 0.35,
                "cutoff_percentile": 75.0,
                "rank_ratio_multiplier": 0.36,
            },
            {
                "id": "SC",
                "label": "SC",
                "population_share": 0.2,
                "cutoff_percentile": 55.0,
                "rank_ratio_multiplier": 0.12,
            },
        ],
        "distribution_profile": {
            "score_curve": "power_tail",
            "top_0_1_percent_marks": 82,
            "top_1_percent_marks": 66,
            "top_10_percent_marks": 43,
            "median_marks": 21,
            "noise_std_marks": 2.2,
        },
        "training_config": {
            "synthetic_samples": 3000,
            "quantiles": [0.1, 0.5, 0.9],
            "random_seed": 42,
            "lgbm_params": {
                "n_estimators": 80,
                "learning_rate": 0.08,
                "num_leaves": 15,
                "max_depth": 5,
                "min_child_samples": 20,
            },
        },
    }

    # Unauthenticated requests must be rejected before login
    assert isolated_client.get("/api/admin/auth/status").json() == {
        "authenticated": False,
        "configured": True,
    }
    assert isolated_client.post("/api/admin/exams", json=sample_exam).status_code == 401
    assert isolated_client.put("/api/admin/exams/jee_main", json=sample_exam).status_code == 401
    assert isolated_client.delete("/api/admin/exams/jee_main").status_code == 401
    assert isolated_client.post("/api/admin/exams/jee_main/train").status_code == 401

    # Wrong passkey is rejected
    bad_login = isolated_client.post("/api/admin/auth/login", json={"admin_key": "wrong-key"})
    assert bad_login.status_code == 401

    # Valid passkey sets HttpOnly admin session cookie
    login_resp = isolated_client.post(
        "/api/admin/auth/login",
        json={"admin_key": "test-admin-passkey"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["authenticated"] is True

    create_resp = isolated_client.post("/api/admin/exams", json=sample_exam)
    assert create_resp.status_code == 201

    train_resp = isolated_client.post("/api/admin/exams/gate_cs/train")
    assert train_resp.status_code == 200
    assert train_resp.json()["model_ready"] is True

    pred_moderate = isolated_client.post(
        "/api/predict/gate_cs",
        json={
            "subject_scores": {"general_aptitude": 12, "core_cs": 55},
            "shift_id": "forenoon_moderate",
            "category_id": "OBC_NCL",
        },
    )
    assert pred_moderate.status_code == 200
    data_mod = pred_moderate.json()
    assert (
        1
        <= data_mod["air_rank"]["optimistic"]
        <= data_mod["air_rank"]["expected"]
        <= data_mod["air_rank"]["conservative"]
        <= 145000
    )
    assert data_mod["category_rank"]["expected"] <= data_mod["air_rank"]["expected"]

    pred_tough = isolated_client.post(
        "/api/predict/gate_cs",
        json={
            "subject_scores": {"general_aptitude": 12, "core_cs": 55},
            "shift_id": "afternoon_tough",
            "category_id": "OBC_NCL",
        },
    )
    assert pred_tough.status_code == 200
    assert pred_tough.json()["air_rank"]["expected"] <= data_mod["air_rank"]["expected"]

    del_resp = isolated_client.delete("/api/admin/exams/gate_cs")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted_config"] is True
    assert del_resp.json()["deleted_model"] is True

    # Logout revokes admin session
    logout_resp = isolated_client.post("/api/admin/auth/logout")
    assert logout_resp.status_code == 200
    assert logout_resp.json()["authenticated"] is False
    assert isolated_client.post("/api/admin/exams", json=sample_exam).status_code == 401
