"""Integration and domain-rule tests for the College Predictor engine, APIs, and Admin dataset workflow."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import college_db, college_predictor, config as app_config
from backend.app.ingestion import service as ingestion_service
from backend.app.ingestion.parsers import parse_uploaded_dataset
from backend.app.main import create_app
from backend.app.routers import admin_datasets, colleges as colleges_router


SAMPLE_JOSAA_ROWS = [
    # IIT Bombay CSE: AI quota, OPEN & OBC-NCL, Gender-Neutral & Female-only + Preparatory row
    {
        "examination_code": "jee_adv",
        "authority_code": "JOSAA",
        "institute_name": "Indian Institute of Technology Bombay",
        "college_type": "IIT",
        "city": "Mumbai",
        "state": "Maharashtra",
        "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
        "year": 2026,
        "round_number": 5,
        "quota_code": "AI",
        "category_code": "OPEN",
        "seat_pool_code": "Gender-Neutral",
        "opening_rank": 1,
        "closing_rank": 68,
        "nirf_rank": 3,
    },
    {
        "examination_code": "jee_adv",
        "authority_code": "JOSAA",
        "institute_name": "Indian Institute of Technology Bombay",
        "college_type": "IIT",
        "city": "Mumbai",
        "state": "Maharashtra",
        "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
        "year": 2026,
        "round_number": 5,
        "quota_code": "AI",
        "category_code": "OBC-NCL",
        "seat_pool_code": "Gender-Neutral",
        "opening_rank": 12,
        "closing_rank": 58,
    },
    {
        "examination_code": "jee_adv",
        "authority_code": "JOSAA",
        "institute_name": "Indian Institute of Technology Bombay",
        "college_type": "IIT",
        "city": "Mumbai",
        "state": "Maharashtra",
        "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
        "year": 2026,
        "round_number": 5,
        "quota_code": "AI",
        "category_code": "OPEN",
        "seat_pool_code": "Female-only",
        "opening_rank": 95,
        "closing_rank": 340,
    },
    {
        "examination_code": "jee_adv",
        "authority_code": "JOSAA",
        "institute_name": "Indian Institute of Technology Bombay",
        "college_type": "IIT",
        "city": "Mumbai",
        "state": "Maharashtra",
        "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
        "year": 2026,
        "round_number": 5,
        "quota_code": "AI",
        "category_code": "SC",
        "seat_pool_code": "Gender-Neutral",
        "opening_rank": "10P",
        "closing_rank": "22P",
    },
    # NIT Trichy CSE: JoSAA HS vs OS
    {
        "examination_code": "jee_main",
        "authority_code": "JOSAA",
        "institute_name": "National Institute of Technology, Tiruchirappalli",
        "college_type": "NIT",
        "city": "Tiruchirappalli",
        "state": "Tamil Nadu",
        "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
        "year": 2026,
        "round_number": 5,
        "quota_code": "HS",
        "category_code": "OPEN",
        "seat_pool_code": "Gender-Neutral",
        "opening_rank": 850,
        "closing_rank": 4200,
    },
    {
        "examination_code": "jee_main",
        "authority_code": "JOSAA",
        "institute_name": "National Institute of Technology, Tiruchirappalli",
        "college_type": "NIT",
        "city": "Tiruchirappalli",
        "state": "Tamil Nadu",
        "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
        "year": 2026,
        "round_number": 5,
        "quota_code": "OS",
        "category_code": "OPEN",
        "seat_pool_code": "Gender-Neutral",
        "opening_rank": 150,
        "closing_rank": 1150,
    },
    {
        "examination_code": "jee_main",
        "authority_code": "JOSAA",
        "institute_name": "National Institute of Technology, Tiruchirappalli",
        "college_type": "NIT",
        "city": "Tiruchirappalli",
        "state": "Tamil Nadu",
        "programme_name": "Computer Science and Engineering (4 Years, Bachelor of Technology)",
        "year": 2025,
        "round_number": 6,
        "quota_code": "OS",
        "category_code": "OPEN",
        "seat_pool_code": "Gender-Neutral",
        "opening_rank": 180,
        "closing_rank": 1220,
    },
    # CSAB Special NIT Trichy ECE: Uses CRL Rank even for OBC-NCL
    {
        "examination_code": "jee_main",
        "authority_code": "CSAB",
        "institute_name": "National Institute of Technology, Tiruchirappalli",
        "college_type": "NIT",
        "city": "Tiruchirappalli",
        "state": "Tamil Nadu",
        "programme_name": "Electronics and Communication Engineering (4 Years, Bachelor of Technology)",
        "year": 2026,
        "round_number": 2,
        "quota_code": "OS",
        "category_code": "OBC-NCL",
        "seat_pool_code": "Gender-Neutral",
        "opening_rank": 5400,
        "closing_rank": 7800,
    },
]

SAMPLE_MCC_ROWS = [
    {
        "examination_code": "neet_ug",
        "authority_code": "MCC",
        "institute_name": "AIIMS New Delhi",
        "college_type": "AIIMS",
        "city": "New Delhi",
        "state": "Delhi",
        "programme_name": "MBBS",
        "year": 2026,
        "round_number": 3,
        "quota_code": "OPEN_SEAT",
        "category_code": "OPEN",
        "seat_pool_code": "All",
        "opening_rank": 1,
        "closing_rank": 48,
    },
    {
        "examination_code": "neet_ug",
        "authority_code": "MCC",
        "institute_name": "Maulana Azad Medical College, New Delhi",
        "college_type": "Central Medical",
        "city": "New Delhi",
        "state": "Delhi",
        "programme_name": "MBBS",
        "year": 2026,
        "round_number": 3,
        "quota_code": "CENTRAL_DU",
        "category_code": "OPEN",
        "seat_pool_code": "All",
        "opening_rank": 90,
        "closing_rank": 1100,
    },
    {
        "examination_code": "neet_ug",
        "authority_code": "MCC",
        "institute_name": "Maulana Azad Medical College, New Delhi",
        "college_type": "Govt Medical",
        "city": "New Delhi",
        "state": "Delhi",
        "programme_name": "MBBS",
        "year": 2026,
        "round_number": 3,
        "quota_code": "AIQ",
        "category_code": "OPEN",
        "seat_pool_code": "All",
        "opening_rank": 60,
        "closing_rank": 145,
    },
]


@pytest.fixture()
def college_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    test_db = tmp_path / "test_college_predictor.db"
    monkeypatch.setenv("RANK_PREDICTOR_ADMIN_KEY", "test-admin-passkey")
    for mod in (app_config, college_db, college_predictor, ingestion_service, colleges_router, admin_datasets):
        monkeypatch.setattr(mod, "COLLEGE_DB_PATH", test_db)

    college_db.init_college_db(test_db)

    # Ingest published sample JoSAA 2026, JoSAA 2025, CSAB 2026, MCC 2026
    josaa_2026 = parse_uploaded_dataset(
        "josaa_2026.json",
        json.dumps([r for r in SAMPLE_JOSAA_ROWS if r["authority_code"] == "JOSAA" and r["year"] == 2026]).encode(),
        default_exam="jee_main",
        default_authority="JOSAA",
        default_year=2026,
        default_round=5,
    )
    ingestion_service.ingest_parsed_dataset(
        josaa_2026,
        examination_code="jee_main",
        authority_code="JOSAA",
        counselling_year=2026,
        round_number=5,
        source_name="JoSAA 2026 Test",
        source_url="https://josaa.nic.in/",
        publish_immediately=True,
        is_final_round=True,
        db_path=test_db,
    )

    josaa_2025 = parse_uploaded_dataset(
        "josaa_2025.json",
        json.dumps([r for r in SAMPLE_JOSAA_ROWS if r["authority_code"] == "JOSAA" and r["year"] == 2025]).encode(),
        default_exam="jee_main",
        default_authority="JOSAA",
        default_year=2025,
        default_round=6,
    )
    ingestion_service.ingest_parsed_dataset(
        josaa_2025,
        examination_code="jee_main",
        authority_code="JOSAA",
        counselling_year=2025,
        round_number=6,
        source_name="JoSAA 2025 Test",
        source_url="https://josaa.nic.in/",
        publish_immediately=True,
        is_final_round=True,
        db_path=test_db,
    )

    csab_2026 = parse_uploaded_dataset(
        "csab_2026.json",
        json.dumps([r for r in SAMPLE_JOSAA_ROWS if r["authority_code"] == "CSAB"]).encode(),
        default_exam="jee_main",
        default_authority="CSAB",
        default_year=2026,
        default_round=2,
    )
    ingestion_service.ingest_parsed_dataset(
        csab_2026,
        examination_code="jee_main",
        authority_code="CSAB",
        counselling_year=2026,
        round_number=2,
        source_name="CSAB 2026 Test",
        source_url="https://csab.nic.in/",
        publish_immediately=True,
        is_final_round=True,
        db_path=test_db,
    )

    mcc_2026 = parse_uploaded_dataset(
        "mcc_2026.json",
        json.dumps(SAMPLE_MCC_ROWS).encode(),
        default_exam="neet_ug",
        default_authority="MCC",
        default_year=2026,
        default_round=3,
    )
    ingestion_service.ingest_parsed_dataset(
        mcc_2026,
        examination_code="neet_ug",
        authority_code="MCC",
        counselling_year=2026,
        round_number=3,
        source_name="MCC 2026 Test",
        source_url="https://mcc.nic.in/",
        publish_immediately=True,
        is_final_round=True,
        db_path=test_db,
    )

    app = create_app()
    with TestClient(app) as client:
        yield client


def test_lower_rank_than_opening_is_safe_and_hs_os_rules(college_client: TestClient) -> None:
    # CRL 50 (better than NIT Trichy OS Opening Rank 150!), Home State = Maharashtra (so TN NIT = OS only)
    resp = college_client.post(
        "/api/colleges/predict",
        json={
            "examination_code": "jee_main",
            "crl_rank": 50,
            "category": "OPEN",
            "gender": "Gender-Neutral",
            "home_state": "Maharashtra",
            "authority": "JOSAA",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_matches"] == 1
    item = data["results"][0]
    assert item["quota"] == "OS"
    assert item["likelihood"] == "Safe"
    assert "Opening Rank" in item["explanation"]
    assert len(item["previous_year_cutoffs"]) >= 1


def test_csab_uses_crl_not_category_rank(college_client: TestClient) -> None:
    resp = college_client.post(
        "/api/colleges/predict",
        json={
            "examination_code": "jee_main",
            "crl_rank": 6500,
            "category_rank": 1800,
            "category": "OBC-NCL",
            "authority": "CSAB",
        },
    )
    assert resp.status_code == 200
    results = resp.json()["results"]
    assert len(results) == 1
    assert results[0]["rank_type"] == "CRL"
    assert results[0]["user_applicable_rank"] == 6500
    assert results[0]["likelihood"] == "Safe"


def test_jee_advanced_strict_iit_and_female_pool_no_preparatory(college_client: TestClient) -> None:
    # Female candidate with CRL 250 sees both Gender-Neutral & Female-only IITB CSE (and NO preparatory SC rows)
    resp = college_client.post(
        "/api/colleges/predict",
        json={
            "examination_code": "jee_adv",
            "crl_rank": 250,
            "category": "OPEN",
            "gender": "Female-only",
            "home_state": "Karnataka",
            "include_unlikely": True,
        },
    )
    assert resp.status_code == 200
    results = resp.json()["results"]
    assert all(r["college_type"] == "IIT" and r["quota"] == "AI" for r in results)
    female_hits = [r for r in results if r["seat_pool"] == "Female-only"]
    assert len(female_hits) == 1 and female_hits[0]["likelihood"] == "Safe"


def test_neet_institutional_quotas_and_missing_state_notice(college_client: TestClient) -> None:
    # Domicile = Maharashtra -> does NOT get CENTRAL_DU (Delhi Univ 85%), gets AIIMS OPEN_SEAT & MAMC AIQ 15%
    r_mh = college_client.post(
        "/api/colleges/predict",
        json={
            "examination_code": "neet_ug",
            "crl_rank": 100,
            "category": "OPEN",
            "home_state": "Maharashtra",
            "include_unlikely": True,
        },
    )
    assert r_mh.status_code == 200
    quotas_mh = {r["quota"] for r in r_mh.json()["results"]}
    assert "CENTRAL_DU" not in quotas_mh
    assert "OPEN_SEAT" in quotas_mh
    assert "AIQ" in quotas_mh

    # Requesting unimported State Quota generates transparent notice instead of fabricating cutoffs
    r_state = college_client.post(
        "/api/colleges/predict",
        json={
            "examination_code": "neet_ug",
            "crl_rank": 5000,
            "category": "OPEN",
            "authority": "STATE_MEDICAL",
            "home_state": "Maharashtra",
        },
    )
    assert r_state.status_code == 200
    assert r_state.json()["total_matches"] == 0
    assert any("Data unavailable" in n or "State Medical Counselling" in n for n in r_state.json()["notices"])


def test_search_detail_compare_and_provenance(college_client: TestClient) -> None:
    filters = college_client.get("/api/colleges/filters?examination_code=jee_main").json()
    assert 2026 in filters["years"]

    search = college_client.get("/api/colleges/search?q=Tiruchirappalli").json()
    assert search["total"] >= 1
    inst_id = search["items"][0]["id"]

    detail = college_client.get(f"/api/colleges/{inst_id}").json()
    assert detail["institution"]["id"] == inst_id

    cmp_res = college_client.post(
        "/api/colleges/compare",
        json={"examination_code": "jee_main", "items": [{"institution_id": inst_id}]},
    )
    assert cmp_res.status_code == 200 and cmp_res.json()["count"] == 1

    versions = college_client.get("/api/colleges/datasets/versions").json()
    assert len(versions) >= 4


def test_admin_dataset_upload_verify_publish_and_rollback(college_client: TestClient) -> None:
    # Unauthenticated upload must fail 401
    unauth = college_client.get("/api/admin/datasets/versions")
    assert unauth.status_code == 401

    login = college_client.post("/api/admin/auth/login", json={"admin_key": "test-admin-passkey"})
    assert login.status_code == 200

    csv_content = (
        "institute_name,college_type,city,state,programme_name,quota,category,seat_pool,opening_rank,closing_rank\n"
        "King George Medical University,Govt Medical,Lucknow,Uttar Pradesh,MBBS,STATE_QUOTA,OPEN,All,1500,4800\n"
        "Invalid Rank College,Govt Medical,Lucknow,Uttar Pradesh,MBBS,STATE_QUOTA,OPEN,All,5000,200\n"
    ).encode("utf-8")

    upload = college_client.post(
        "/api/admin/datasets/upload",
        data={
            "examination_code": "neet_ug",
            "authority_code": "STATE_MEDICAL",
            "counselling_year": "2026",
            "round_number": "2",
            "source_name": "UPDGME 2026 Round 2",
            "source_url": "https://upneet.gov.in/",
            "is_final_round": "true",
        },
        files={"file": ("up_state.csv", csv_content, "text/csv")},
    )
    assert upload.status_code == 200
    body = upload.json()
    assert body["status"] == "pending_review"
    assert body["inserted_rows"] == 1
    assert body["invalid_rows"] == 1
    vid = body["version_id"]

    # Before publishing, STATE_MEDICAL must NOT be live
    before_pub = college_client.post(
        "/api/colleges/predict",
        json={"examination_code": "neet_ug", "crl_rank": 2000, "authority": "STATE_MEDICAL"},
    ).json()
    assert before_pub["total_matches"] == 0

    # Publish after human review
    pub = college_client.post(f"/api/admin/datasets/versions/{vid}/publish")
    assert pub.status_code == 200 and pub.json()["status"] == "published"

    after_pub = college_client.post(
        "/api/colleges/predict",
        json={"examination_code": "neet_ug", "crl_rank": 2000, "authority": "STATE_MEDICAL"},
    ).json()
    assert after_pub["total_matches"] == 1 and after_pub["results"][0]["likelihood"] == "Safe"

    # Rollback excludes it again
    rb = college_client.post(f"/api/admin/datasets/versions/{vid}/rollback")
    assert rb.status_code == 200 and rb.json()["status"] == "rolled_back"

    after_rb = college_client.post(
        "/api/colleges/predict",
        json={"examination_code": "neet_ug", "crl_rank": 2000, "authority": "STATE_MEDICAL"},
    ).json()
    assert after_rb["total_matches"] == 0
